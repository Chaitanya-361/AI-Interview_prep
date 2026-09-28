// Type declarations to support LangChain with NodeNext module resolution
declare module '@langchain/core/prompts' {
    export class ChatPromptTemplate {
        static fromMessages(messages: any[]): any;
    }
    export class MessagesPlaceholder {
        constructor(variableName: string);
    }
    export class PromptTemplate {
        static fromTemplate(template: string): any;
    }
}

declare module '@langchain/core/messages' {
    export class BaseMessage {
        content: string | any[];
        name?: string;
    }
    export class HumanMessage extends BaseMessage {
        constructor(content: string | any[]);
    }
    export class AIMessage extends BaseMessage {
        constructor(content: string | any[]);
    }
    export class SystemMessage extends BaseMessage {
        constructor(content: string | any[]);
    }
}

declare module '@langchain/core/output_parsers' {
    export class StringOutputParser {
        constructor();
    }
}

declare module '@langchain/core/runnables' {
    export class RunnableSequence {
        static from(steps: any[]): any;
    }
}
