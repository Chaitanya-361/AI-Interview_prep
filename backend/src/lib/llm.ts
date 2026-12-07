import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatPromptTemplate, MessagesPlaceholder } from '@langchain/core/prompts';
import { HumanMessage, AIMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { z } from 'zod';
import type { CompanyInterviewIntel } from '../mcp/mcpSearchServer.js';

// ==========================================
// 1. Zod Schemas & TypeScript Types
// ==========================================

export const ResumeAnalysisSchema = z.object({
    atsScore: z.number().min(0).max(100).describe('Overall ATS compatibility score between 0 and 100'),
    strengths: z.array(z.string()).describe('Top strengths identified in the resume (3 to 5 items)'),
    weaknesses: z.array(z.string()).describe('Areas of improvement or weaknesses (3 to 5 items)'),
    skillGaps: z.array(z.string()).describe('Missing industry standard technical skills or certifications'),
    suggestions: z.array(
        z.object({
            original: z.string().describe('Weak or unquantified bullet point from the resume'),
            suggested: z.string().describe('Improved high-impact, metric-driven bullet point'),
            reason: z.string().describe('Explanation of why this change improves ATS ranking and clarity'),
        })
    ).describe('Actionable bullet-point improvements with metrics'),
});

export type ResumeAnalysisResult = z.infer<typeof ResumeAnalysisSchema>;

export const InterviewEvaluationSchema = z.object({
    overallScore: z.number().min(0).max(100).describe('Overall candidate performance score between 0 and 100'),
    communication: z.number().min(0).max(100).describe('Communication quality, structure, and articulation score between 0 and 100'),
    technical: z.number().min(0).max(100).describe('Technical depth, problem-solving, and accuracy score between 0 and 100'),
    feedback: z.object({
        strengths: z.array(z.string()).describe('Specific candidate strengths observed during the session'),
        areasToImprove: z.array(z.string()).describe('Concrete areas where candidate needs to improve'),
        finalVerdict: z.string().describe('Clear, concise hiring recommendation and concluding verdict'),
    }),
});

export type InterviewEvaluationResult = z.infer<typeof InterviewEvaluationSchema>;

export interface InterviewMessageInput {
    role: 'user' | 'model' | 'assistant';
    parts: { text: string }[];
}

export interface InterviewResponseParams {
    company: string;
    role: string;
    difficulty: string;
    type: string;
    history: InterviewMessageInput[];
    userMessage: string;
    resumeContext?: string;
    companyIntel?: CompanyInterviewIntel | null;
}

export interface ChatModelOptions {
    temperature?: number;
    modelName?: string;
    maxOutputTokens?: number;
}

// ==========================================
// 2. LangChain Chat Model Factory
// ==========================================

/**
 * Returns an initialized LangChain ChatGoogleGenerativeAI model.
 * Consistent with getEmbeddingModel in embeddings.ts.
 */
export const getChatModel = (options: ChatModelOptions = {}): ChatGoogleGenerativeAI => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();

    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
        throw new Error('GEMINI_API_KEY is not configured for LangChain LLM');
    }

    const modelName = options.modelName || process.env.GEMINI_MODEL || 'gemini-3.5-flash';

    return new ChatGoogleGenerativeAI({
        model: modelName,
        apiKey,
        temperature: options.temperature ?? 0.7,
        maxRetries: 2,
        ...(typeof options.maxOutputTokens === 'number' ? { maxOutputTokens: options.maxOutputTokens } : {}),
    });
};

/**
 * Helper to robustly extract and validate JSON responses when structured output
 * requires fallback processing.
 */
function parseJsonFallback<T>(rawText: string, schema?: z.ZodSchema<T>): T {
    let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();

    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleaned = cleaned.substring(firstBrace, lastBrace + 1);
    }

    try {
        const parsed = JSON.parse(cleaned);
        if (schema) {
            return schema.parse(parsed);
        }
        return parsed as T;
    } catch (error: any) {
        throw new Error(`Failed to parse AI response as structured JSON: ${error?.message || error}`);
    }
}

// ==========================================
// 3. Resume ATS Analysis with LangChain
// ==========================================

/**
 * Analyzes resume content using LangChain ChatGoogleGenerativeAI with structured Zod output.
 */
export const analyzeResumeText = async (resumeText: string): Promise<ResumeAnalysisResult> => {
    const model = getChatModel({ temperature: 0.2 });

    const prompt = ChatPromptTemplate.fromMessages([
        [
            'system',
            `You are an expert ATS (Applicant Tracking System) scanner and elite tech career coach.
Analyze the candidate's resume thoroughly against modern technology industry standards.
Evaluate readability, keyword optimization, project depth, impact metrics, and clarity.
Provide an objective atsScore (0-100), top strengths, critical weaknesses, skill gaps, and specific bullet-point suggestions with measurable action verbs and metrics.`,
        ],
        [
            'human',
            `Candidate Resume Content:
-----------------------------
{resumeText}
-----------------------------
Analyze this resume and provide the structured evaluation according to the required schema.`,
        ],
    ]);

    try {
        const structuredModel = model.withStructuredOutput(ResumeAnalysisSchema, {
            name: 'resume_analysis',
        });
        const chain = prompt.pipe(structuredModel);
        const result = await chain.invoke({ resumeText });
        return result as ResumeAnalysisResult;
    } catch (err: any) {
        console.warn('LangChain structured output fallback engaged for resume analysis:', err?.message || err);
        const fallbackChain = prompt.pipe(model).pipe(new StringOutputParser());
        const rawOutput = await fallbackChain.invoke({ resumeText });
        return parseJsonFallback<ResumeAnalysisResult>(rawOutput, ResumeAnalysisSchema);
    }
};

// ==========================================
// 4. Tailored Cover Letter Generation with LangChain LCEL
// ==========================================

/**
 * Generates a tailored cover letter using a LangChain Runnable Sequence.
 */
export const generateCoverLetter = async (
    resumeText: string,
    jobDescription: string
): Promise<string> => {
    const model = getChatModel({ temperature: 0.5 });

    const prompt = ChatPromptTemplate.fromMessages([
        [
            'system',
            `You are an expert career coach and professional copywriter.
Write a highly tailored, professional, and compelling cover letter for the specified job description, directly leveraging the candidate's verified experiences and achievements from their resume.

Guidelines:
- Return PLAIN TEXT ONLY (no markdown headers, no asterisks, no bullet points, no bold formatting).
- Structure into standard professional layout: Candidate Header info placeholder, Salutation, Engaging Hook/Intro, 2 Body paragraphs highlighting specific quantified accomplishments matching the JD, and a confident Closing Call to Action.
- Do NOT hallucinate or fabricate experiences not found in the resume.
- Keep the length around 3 to 4 impactful paragraphs.`,
        ],
        [
            'human',
            `Job Description:
            {jobDescription}

            Candidate Resume:
            {resumeText}`,
        ],
    ]);

    const chain = prompt.pipe(model).pipe(new StringOutputParser());
    const response = await chain.invoke({
        jobDescription,
        resumeText,
    });

    return response.trim();
};

// ==========================================
// 5. Interactive Interview Simulation with LangChain
// ==========================================

/**
 * Generates the next interviewer turn in an ongoing mock interview.
 * Incorporates MCP company intelligence, LangChain pgvector embeddings context, and full conversation history.
 */
export const generateInterviewResponse = async ({
    company,
    role,
    difficulty,
    type,
    history,
    userMessage,
    resumeContext,
    companyIntel,
}: InterviewResponseParams): Promise<string> => {
    const model = getChatModel({ temperature: 0.7 });

    // Build comprehensive system instruction
    let systemInstruction = `You are an expert interviewer at ${company} conducting a ${type} interview for a candidate applying for the ${role} position (Difficulty: ${difficulty}).

Rules:
1. Ask ONE single focused question at a time. Never dump multiple questions together.
2. Stay strictly in character as an interviewer at ${company}.
3. Acknowledge and briefly critique the candidate's previous response before moving to the next question or probing deeper.
4. Keep responses concise, direct, and conversational.`;

    if (companyIntel) {
        const focusAreas = Array.isArray(companyIntel.coreFocusAreas) ? companyIntel.coreFocusAreas.join('; ') : '';
        const recentQs = Array.isArray(companyIntel.recentQuestions)
            ? companyIntel.recentQuestions.slice(0, 4).map(q => `- ${q}`).join('\n')
            : '';

        systemInstruction += `\n\n--- REAL-WORLD ${company.toUpperCase()} INTERVIEW INTELLIGENCE (Retrieved via MCP Live Search) ---
Interview Style & Bar: ${companyIntel.interviewStyle || ''}
Company Cultural Notes: ${companyIntel.companyCultureNotes || ''}
Core Technical Focus: ${focusAreas}
Verified Questions from Candidates:
${recentQs}

Instructions: Incorporate the authentic ${company} interview bar and prioritize the core focus areas and question archetypes above.`;
    }

    if (resumeContext && resumeContext.trim().length > 0) {
        systemInstruction += `\n\n--- CANDIDATE'S VERIFIED RESUME PROJECTS & TECH (Retrieved via LangChain Embeddings) ---
${resumeContext}

Instructions: Directly challenge the candidate on the real-world technologies, architecture choices, and metrics from their resume shown above. Ask how they would apply their past experience to problems at ${company}.`;
    }

    // Convert history into LangChain BaseMessage instances
    const langChainMessages: BaseMessage[] = [];
    for (const msg of history) {
        const textContent = msg.parts.map(p => p.text).join('\n').trim();
        if (!textContent) continue;

        if (msg.role === 'model' || msg.role === 'assistant') {
            langChainMessages.push(new AIMessage(textContent));
        } else {
            langChainMessages.push(new HumanMessage(textContent));
        }
    }

    const prompt = ChatPromptTemplate.fromMessages([
        ['system', '{systemInstruction}'],
        new MessagesPlaceholder('chat_history'),
        ['human', '{userMessage}'],
    ]);

    const chain = prompt.pipe(model).pipe(new StringOutputParser());

    const maxAttempts = 3;
    let lastError: any;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            const reply = await chain.invoke({
                systemInstruction,
                chat_history: langChainMessages,
                userMessage,
            });
            const trimmed = (reply || '').trim();
            if (!trimmed) {
                throw new Error('Model returned an empty response');
            }
            return trimmed;
        } catch (err: any) {
            lastError = err;
            const msg = String(err?.message || err);
            const isTransient = /429|503|500|overloaded|rate|timeout|ECONNRESET|fetch failed|empty response/i.test(msg);
            if (!isTransient || attempt === maxAttempts) {
                throw err;
            }
            const delayMs = 1000 * attempt;
            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
    }

    throw lastError;
};

// ==========================================
// 6. Interview Scorecard Evaluation with LangChain
// ==========================================

/**
 * Evaluates the full interview transcript using LangChain structured output.
 */
export const evaluateInterview = async (
    company: string,
    role: string,
    historyText: string
): Promise<InterviewEvaluationResult> => {
    const model = getChatModel({ temperature: 0.2 });

    const prompt = ChatPromptTemplate.fromMessages([
        [
            'system',
            `You are a senior hiring manager and talent evaluator at {company} reviewing an interview transcript for the {role} position.
Evaluate the candidate's performance across communication, technical depth, problem-solving, and alignment with {company}'s bar.
Provide objective numeric scores between 0 and 100 for overallScore, communication, and technical, along with detailed qualitative feedback (strengths, areas to improve, and a clear final verdict).`,
        ],
        [
            'human',
            `Interview Transcript:
-----------------------------
{historyText}
-----------------------------
Evaluate this candidate and provide the structured assessment according to the required schema.`,
        ],
    ]);

    try {
        const structuredModel = model.withStructuredOutput(InterviewEvaluationSchema, {
            name: 'interview_evaluation',
        });
        const chain = prompt.pipe(structuredModel);
        const result = await chain.invoke({
            company,
            role,
            historyText,
        });
        return result as InterviewEvaluationResult;
    } catch (err: any) {
        console.warn('LangChain structured output fallback engaged for interview evaluation:', err?.message || err);
        const fallbackChain = prompt.pipe(model).pipe(new StringOutputParser());
        const rawOutput = await fallbackChain.invoke({
            company,
            role,
            historyText,
        });
        return parseJsonFallback<InterviewEvaluationResult>(rawOutput, InterviewEvaluationSchema);
    }
};
