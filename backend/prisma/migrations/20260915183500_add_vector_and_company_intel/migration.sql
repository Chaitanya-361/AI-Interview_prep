-- Enable pgvector extension if not already enabled
CREATE EXTENSION IF NOT EXISTS vector;

-- AlterTable resume_chunks
ALTER TABLE "resume_chunks" ADD COLUMN IF NOT EXISTS "embedding" vector(768);

-- CreateIndex on resume_chunks embedding with HNSW index for cosine distance search
CREATE INDEX IF NOT EXISTS "resume_chunks_embedding_idx" ON "resume_chunks" USING hnsw ("embedding" vector_cosine_ops);

-- AlterTable interview_sessions
ALTER TABLE "interview_sessions" ADD COLUMN IF NOT EXISTS "company_intel" JSONB;
