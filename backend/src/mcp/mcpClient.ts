import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcpSearchServer, type CompanyInterviewIntel } from './mcpSearchServer.js';

let mcpClientInstance: Client | null = null;
let isConnected = false;

/**
 * Initializes and connects the internal MCP client to the MCP search server.
 */
async function getConnectedMcpClient(): Promise<Client> {
    if (mcpClientInstance && isConnected) {
        return mcpClientInstance;
    }

    const server = createMcpSearchServer();
    const client = new Client(
        {
            name: 'interview-prep-backend-client',
            version: '1.0.0',
        },
        {
            capabilities: {}
        }
    );

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    await server.connect(serverTransport);
    await client.connect(clientTransport);

    mcpClientInstance = client;
    isConnected = true;

    return mcpClientInstance;
}

/**
 * Invokes the MCP tool `search_company_interview_intel` to retrieve real-world,
 * recent interview questions and patterns for the target company and role.
 */
export async function getCompanyInterviewIntel(
    company: string,
    role: string,
    type: string,
    difficulty?: string
): Promise<CompanyInterviewIntel> {
    try {
        const client = await getConnectedMcpClient();

        // Call tool over Model Context Protocol
        const result = await client.callTool({
            name: 'search_company_interview_intel',
            arguments: {
                company,
                role,
                type,
                difficulty: difficulty || 'Medium'
            }
        });

        const content = (result as any)?.content;
        if (Array.isArray(content) && content.length > 0 && content[0]?.text) {
            const parsed = JSON.parse(content[0].text) as CompanyInterviewIntel;
            return parsed;
        }

        throw new Error('MCP tool returned unexpected content structure');
    } catch (error: any) {
        console.error('MCP Tool Call Error:', error?.message || error);

        // Safe fallback in case of connection or search error
        return {
            company,
            role,
            type,
            recentQuestions: [
                `Walk me through the architecture of a complex project you developed.`,
                `How do you handle production incidents, debugging, and rollback strategies at ${company}?`,
                `Tell me about a time you had to balance technical debt with delivery speed.`
            ],
            coreFocusAreas: [
                `${company} engineering standards`,
                'System reliability and edge-case handling',
                'Modular architecture and clean code'
            ],
            interviewStyle: `Standard ${difficulty || 'Medium'} interview focusing on practical engineering skills.`,
            companyCultureNotes: `Emphasizes high quality, reliability, and clear technical communication.`,
            sourceSummary: `Default interview template (MCP search fallback)`
        };
    }
}
