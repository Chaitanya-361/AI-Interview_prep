import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { prisma } from './prisma.js';
import { chunkText } from './chunking.js';

let embeddingModelInstance: GoogleGenerativeAIEmbeddings | null = null;

export const getEmbeddingModel = (): GoogleGenerativeAIEmbeddings => {
    if (embeddingModelInstance) return embeddingModelInstance;

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
        throw new Error('GEMINI_API_KEY is not configured for LangChain embeddings');
    }

    embeddingModelInstance = new GoogleGenerativeAIEmbeddings({
        model: 'gemini-embedding-001',
        apiKey,
        outputDimensionality: 768,
    });

    return embeddingModelInstance;
};

/**
 * Ensures the pgvector extension and embedding column exist in the database.
 */
export const ensureVectorColumn = async (): Promise<void> => {
    try {
        await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS vector;`);
        await prisma.$executeRawUnsafe(`ALTER TABLE "resume_chunks" ADD COLUMN IF NOT EXISTS "embedding" vector(768);`);
        await prisma.$executeRawUnsafe(`ALTER TABLE "interview_sessions" ADD COLUMN IF NOT EXISTS "company_intel" JSONB;`);
    } catch (err: any) {
        console.warn('Vector column initialization warning (will retry on query):', err?.message || err);
    }
};

export interface ChunkToEmbed {
    text: string;
    chunkIndex?: number;
}

/**
 * Generates LangChain embeddings for text chunks and persists them with pgvector in PostgreSQL.
 */
export const embedAndStoreResumeChunks = async (
    resumeId: string,
    chunks: ChunkToEmbed[]
): Promise<number> => {
    if (!chunks || chunks.length === 0) return 0;

    await ensureVectorColumn();

    // Clear old chunks for this resume
    await prisma.resumeChunk.deleteMany({
        where: { resumeId }
    });

    const model = getEmbeddingModel();
    const texts = chunks.map(c => c.text);

    // LangChain batch document embedding
    const embeddings = await model.embedDocuments(texts);

    // Save chunks to DB and attach vector embeddings
    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i]!;
        const embedding = embeddings[i];

        const createdChunk = await prisma.resumeChunk.create({
            data: {
                resumeId,
                chunkText: chunk.text,
            }
        });

        if (embedding && embedding.length > 0) {
            const vectorStr = `[${embedding.join(',')}]`;
            await prisma.$executeRawUnsafe(
                `UPDATE "resume_chunks" SET "embedding" = $1::vector WHERE "id" = $2`,
                vectorStr,
                createdChunk.id
            );
        }
    }

    return chunks.length;
};

export interface RelevantChunkResult {
    id: string;
    chunkText: string;
    similarity: number;
}

/**
 * Performs semantic similarity search against resume chunks using LangChain query embeddings and pgvector.
 */
export const searchRelevantResumeContext = async (
    resumeId: string,
    query: string,
    limit: number = 3
): Promise<RelevantChunkResult[]> => {
    if (!resumeId || !query) return [];

    try {
        await ensureVectorColumn();

        // Check if this resume has any vector embeddings (e.g. if it was uploaded before LangChain was added)
        try {
            const countRows = await prisma.$queryRawUnsafe<Array<{ count: string | number }>>(
                `SELECT COUNT(*) as count FROM "resume_chunks" WHERE "resume_id" = $1 AND "embedding" IS NOT NULL`,
                resumeId
            );
            const count = Number(countRows[0]?.count || 0);

            if (count === 0) {
                // Automatically generate and store embeddings for this older resume on the fly!
                const resume = await prisma.resume.findUnique({ where: { id: resumeId } });
                if (resume?.rawText) {
                    const textChunks = chunkText(resume.rawText, 500, 50);
                    if (textChunks.length > 0) {
                        await embedAndStoreResumeChunks(resumeId, textChunks);
                    }
                }
            }
        } catch (backfillErr) {
            console.warn('Embedding backfill warning for older resume:', backfillErr);
        }

        const model = getEmbeddingModel();

        // Generate query embedding via LangChain
        const queryEmbedding = await model.embedQuery(query);
        const vectorStr = `[${queryEmbedding.join(',')}]`;

        // Cosine similarity search using pgvector (<=> cosine distance operator)
        const rows = await prisma.$queryRawUnsafe<Array<{ id: string; chunk_text: string; similarity: number }>>(
            `SELECT "id", "chunk_text", 1 - ("embedding" <=> $1::vector) AS similarity
             FROM "resume_chunks"
             WHERE "resume_id" = $2 AND "embedding" IS NOT NULL
             ORDER BY "embedding" <=> $1::vector ASC
             LIMIT $3`,
            vectorStr,
            resumeId,
            limit
        );

        return rows.map(r => ({
            id: r.id,
            chunkText: r.chunk_text,
            similarity: Number(r.similarity),
        }));
    } catch (error: any) {
        console.error('Vector similarity search error, falling back to recent chunks:', error?.message || error);

        // Fallback: return regular chunks if vector search fails
        const fallbackChunks = await prisma.resumeChunk.findMany({
            where: { resumeId },
            take: limit,
        });

        return fallbackChunks.map(c => ({
            id: c.id,
            chunkText: c.chunkText,
            similarity: 1.0,
        }));
    }
};
