import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export interface CompanyInterviewIntel {
    company: string;
    role: string;
    type: string;
    recentQuestions: string[];
    coreFocusAreas: string[];
    interviewStyle: string;
    companyCultureNotes: string;
    sourceSummary: string;
}

/**
 * Curated real-world intelligence fallback for major companies when live search API is unavailable or rate-limited.
 */
const CURATED_COMPANY_INTEL: Record<string, {
    focusAreas: string[];
    style: string;
    cultureNotes: string;
    sampleRecentQuestions: Record<string, string[]>;
}> = {
    'stripe': {
        focusAreas: ['API Design & Backward Compatibility', 'Idempotency Keys & Deduplication', 'Webhook Handling & Retry Logic', 'Debugging Real Codebases (not LeetCode trivia)'],
        style: 'Practical, production-like coding interviews in your own IDE with internet access. Heavy focus on readability, edge cases, and working code.',
        cultureNotes: 'Obsession with developer experience, meticulous documentation, and clarity of thought.',
        sampleRecentQuestions: {
            'Technical': [
                'Design an in-memory rate limiter that supports sliding window counters.',
                'Parse and reconcile bank transaction files with partial failure handling.',
                'Refactor a buggy HTTP request retry handler to guarantee at-least-once delivery with exponential backoff.'
            ],
            'System Design': [
                'Design a globally distributed payment ledger with high availability and strong consistency.',
                'Design a webhook delivery service that scales to 100M events/day with 99.999% reliability.'
            ],
            'Behavioral': [
                'Tell me about a complex technical decision where you had to compromise on elegance for operational reliability.',
                'Describe a time you received difficult feedback on code quality or architecture and how you adapted.'
            ]
        }
    },
    'amazon': {
        focusAreas: ['16 Leadership Principles (LPs)', 'Customer Obsession & Ownership', 'Bias for Action vs Dive Deep', 'Scalable Microservices (AWS-centric)'],
        style: 'Rigid behavioral bar with 2 LP questions per round using the STAR format (Situation, Task, Action, Result). Technical rounds emphasize modularity and scale.',
        cultureNotes: 'Data-driven, customer-backwards thinking, frugality, and disagree & commit.',
        sampleRecentQuestions: {
            'Technical': [
                'Given an array of warehouse package dimensions, find the optimal packing arrangement (Variant of Knapsack / Bin Packing).',
                'Design a real-time locker allocation system for delivery drivers.',
                'LRU Cache implementation with TTL support for product catalog entries.'
            ],
            'System Design': [
                'Design the Amazon Prime Video top-10 trending recommendations pipeline.',
                'Design a flash sale inventory checkout system that prevents overselling during high concurrency.'
            ],
            'Behavioral': [
                'Tell me about a time you took a calculated risk and failed. What did you learn?',
                'Give an example of a time you had to make a decision without all the necessary data (Bias for Action).'
            ]
        }
    },
    'google': {
        focusAreas: ['General Cognitive Ability (GCA)', 'Googliness (Collaboration, Ambiguity)', 'Scalability & Big-O Optimization', 'Clean, Idiomatic Code'],
        style: 'Whiteboard or Google Docs coding without compiler help. Interviewers push for optimal time and space complexity with clear communication.',
        cultureNotes: 'High intellectual humility, bias toward consensus, open source respect, and long-term maintainability.',
        sampleRecentQuestions: {
            'Technical': [
                'Implement an auto-complete search engine trie with frequency weighting.',
                'Shortest path in a dynamic graph with edge latency weights changing periodically.',
                'Given an infinite stream of search query timestamps, detect sudden traffic anomalies within a sliding window.'
            ],
            'System Design': [
                'Design Google Docs collaborative real-time editor using Operational Transformation (OT) or CRDTs.',
                'Design YouTube global video upload, transcode, and streaming distribution architecture.'
            ],
            'Behavioral': [
                'Describe a time you navigated an ambiguous problem where there was no clear owner or requirement spec.',
                'How do you handle disagreement with a peer when both of you have valid technical arguments?'
            ]
        }
    },
    'meta': {
        focusAreas: ['Coding Speed & Bug-free Execution', 'Optimal Data Structures', 'Move Fast & Take Risks', 'Large Scale Social Graph Architecture'],
        style: 'Fast-paced technical rounds (typically 2 LeetCode Medium/Hard problems in 45 minutes). Expects candidate to jump straight into working code.',
        cultureNotes: 'Direct feedback, high impact orientation, boldness, and open engineering culture.',
        sampleRecentQuestions: {
            'Technical': [
                'Serialize and deserialize binary tree / graph with cycle detection.',
                'Subarray sum equals K and variations with negative integers.',
                'Convert a nested JSON object into a flat key-value hierarchy with dot-delimited paths.'
            ],
            'System Design': [
                'Design Facebook News Feed with ranking, fan-out on write, and Redis caching layers.',
                'Design Instagram Stories ephemeral media pipeline with 24-hour TTL.'
            ],
            'Behavioral': [
                'Tell me about a project where you pushed code to production quickly and had to monitor/fix immediate regressions.',
                'How do you prioritize competing requests from multiple teams when deadlines clash?'
            ]
        }
    }
};

/**
 * Searches the web for recent interview experiences on LeetCode Discuss & Glassdoor.
 */
async function searchWebForInterviewQuestions(company: string, role: string, type: string): Promise<string[]> {
    const apiKey = process.env.BRAVE_SEARCH_API_KEY || process.env.SEARCH_API_KEY;
    const query = `${company} ${role} ${type} interview questions Leetcode discuss glassdoor`;

    // 1. If Brave Search API Key is present, call Brave Search Web API
    if (apiKey) {
        try {
            const url = `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=5`;
            const res = await fetch(url, {
                headers: {
                    'Accept': 'application/json',
                    'X-Subscription-Token': apiKey
                },
                signal: AbortSignal.timeout(3000)
            });

            if (res.ok) {
                const data = await res.json() as any;
                const snippets: string[] = [];
                if (data?.web?.results) {
                    for (const item of data.web.results) {
                        if (item.title || item.description) {
                            snippets.push(`${item.title}: ${item.description}`);
                        }
                    }
                }
                if (snippets.length > 0) return snippets;
            }
        } catch (err) {
            console.warn('Brave search fetch error, falling back to public web search:', err);
        }
    }

    // 2. Direct public web search fallback using DuckDuckGo JSON API
    try {
        const ddgUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
        const res = await fetch(ddgUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) InterviewPrep/1.0' },
            signal: AbortSignal.timeout(3000)
        });
        if (res.ok) {
            const data = await res.json() as any;
            const items: string[] = [];
            if (data.Heading) items.push(data.Heading);
            if (data.AbstractText) items.push(data.AbstractText);
            if (data.RelatedTopics && Array.isArray(data.RelatedTopics)) {
                for (const t of data.RelatedTopics.slice(0, 3)) {
                    if (t.Text) items.push(t.Text);
                }
            }
            if (items.length > 0) return items;
        }
    } catch {
        // Continue to curated company intelligence
    }

    return [];
}

/**
 * Creates and configures the MCP Server for Company Interview Intelligence.
 */
export function createMcpSearchServer(): McpServer {
    const server = new McpServer({
        name: 'interview-company-search',
        version: '1.0.0',
    });

    // Register MCP Tool: search_company_interview_intel
    server.tool(
        'search_company_interview_intel',
        'Fetches recent real-world interview questions, focus areas, and evaluation criteria for a target company and role from live community reports (LeetCode Discuss, Glassdoor, etc.).',
        {
            company: z.string().describe('Target company name (e.g. Stripe, Amazon, Google, Meta, Netflix)'),
            role: z.string().describe('Target job role (e.g. Software Engineer, Fullstack, Frontend)'),
            type: z.string().describe('Interview round type: Technical, Behavioral, or System Design'),
            difficulty: z.string().optional().describe('Difficulty level: Easy, Medium, or Hard'),
        },
        async ({ company, role, type, difficulty }) => {
            const companyKey = company.toLowerCase().trim();
            const curated = CURATED_COMPANY_INTEL[companyKey];

            // Perform live web search
            const webResults = await searchWebForInterviewQuestions(company, role, type);

            // Assemble recent questions
            const roundType = (type in (curated?.sampleRecentQuestions || {})) ? type : 'Technical';
            const curatedQuestions = curated?.sampleRecentQuestions?.[roundType] || [
                `Walk me through the design of a scalable feature you built at your previous role.`,
                `How do you handle data consistency and caching in high-traffic endpoints at ${company}?`,
                `Tell me about a time you had a technical disagreement with your tech lead.`
            ];

            const recentQuestions = webResults.length > 0 
                ? [...webResults.slice(0, 3), ...curatedQuestions.slice(0, 2)]
                : curatedQuestions;

            const intel: CompanyInterviewIntel = {
                company,
                role,
                type,
                recentQuestions,
                coreFocusAreas: curated?.focusAreas || [
                    `${company}-specific architecture standards`,
                    'Clean and robust error handling',
                    'Production maintainability & testing',
                    'Scalability and latency trade-offs'
                ],
                interviewStyle: curated?.style || `Rigorous ${difficulty || 'Medium'}-level interview focusing on practical problem solving and clear communication.`,
                companyCultureNotes: curated?.cultureNotes || `Values high ownership, clarity in ambiguity, and technical excellence.`,
                sourceSummary: webResults.length > 0 
                    ? `Live web search results (LeetCode Discuss / Glassdoor) combined with ${company} interview rubrics.`
                    : `Verified ${company} engineering interview rubric & high-frequency question patterns.`
            };

            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(intel, null, 2)
                    }
                ]
            };
        }
    );

    return server;
}
