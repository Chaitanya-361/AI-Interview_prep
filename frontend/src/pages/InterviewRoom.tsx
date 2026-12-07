import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import FormattedChatMessage from '../components/FormattedChatMessage';

// Browser type definitions for SpeechRecognition
const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

interface Message {
  id: string;
  role: string;
  content: string;
}

export default function InterviewRoom() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [session, setSession] = useState<any>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [isAiTyping, setIsAiTyping] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [sendError, setSendError] = useState('');
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetchSession();
    setupSpeechRecognition();
  }, [id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isAiTyping]);

  const setupSpeechRecognition = () => {
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(prev => (prev ? prev + ' ' : '') + transcript.trim());
      };

      recognition.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  };

  const toggleListen = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      if (recognitionRef.current) {
        setInput('');
        recognitionRef.current.start();
        setIsListening(true);
      } else {
        alert("Your browser doesn't support speech recognition. Try Google Chrome.");
      }
    }
  };

  const fetchSession = async () => {
    try {
      const res = await apiFetch(`interview/${id}`);
      setSession(res);
      setMessages(res.messages || []);
      if (res.status === 'completed') navigate(`/interview/${id}/scorecard`);
    } catch (error) {
      console.error(error);
      alert('Failed to load session');
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isAiTyping) return;

    if (isListening) toggleListen();

    const userMessage = input.trim();
    setSendError('');
    setInput('');
    setMessages(prev => [...prev, { id: 'temp', role: 'user', content: userMessage }]);
    setIsAiTyping(true);

    try {
      const res = await apiFetch(`interview/${id}/message`, { method: 'POST', body: JSON.stringify({ content: userMessage }) });
      setMessages(prev => {
        const withoutTemp = prev.filter(m => m.id !== 'temp');
        return Array.isArray(res) ? [...withoutTemp, ...res] : [...withoutTemp, res];
      });
    } catch (error: any) {
      console.error(error);
      setMessages(prev => prev.filter(m => m.id !== 'temp'));
      setInput(userMessage);
      setSendError(error?.message || 'Failed to send message. Please try again.');
    } finally {
      setIsAiTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const endInterview = async () => {
    if (!confirm('Are you sure you want to end the interview?')) return;
    try {
      setLoading(true);
      if (isListening) toggleListen();
      await apiFetch(`interview/${id}/end`, { method: 'POST' });
      navigate(`/interview/${id}/scorecard`);
    } catch (error) {
      console.error(error);
      alert('Failed to end interview');
      setLoading(false);
    }
  };

  if (loading) return <div className="text-center mt-20 text-gray-500 font-medium">Loading interview...</div>;

  return (
    <div className="max-w-4xl mx-auto h-[86vh] flex flex-col bg-white border border-gray-200 rounded-2xl overflow-hidden mt-4 shadow-sm">
      
      {/* Header */}
      <div className="bg-gray-50/90 backdrop-blur-sm border-b border-gray-200 px-6 py-3.5 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-600/10 border border-purple-200 flex items-center justify-center text-purple-700 font-bold text-base shadow-xs">
            {session?.company?.[0]?.toUpperCase() || 'I'}
          </div>
          <div>
            <h2 className="text-base font-bold text-gray-900 leading-tight">
              {session?.company} Interview Simulation
            </h2>
            <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-500 font-medium">
              <span className="text-gray-700 font-semibold">{session?.role}</span>
              <span>•</span>
              <span className="capitalize px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 border border-gray-200/60">
                {session?.difficulty}
              </span>
              <span>•</span>
              <span className="capitalize">{session?.type}</span>
            </div>
          </div>
        </div>
        <button
          onClick={endInterview}
          className="bg-red-50 text-red-600 hover:bg-red-600 hover:text-white px-4 py-2 rounded-xl text-xs font-bold transition-all border border-red-200 hover:border-red-600 shadow-xs cursor-pointer"
        >
          End Interview
        </button>
      </div>

      {/* Chat History */}
      <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 bg-[#fafafa]">
        {messages.map((msg, i) => {
          const isUser = msg.role === 'user';
          return (
            <div key={i} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
              {/* Role Header Badge */}
              <div className="flex items-center gap-1.5 mb-1.5 px-1 text-xs text-gray-400 font-medium">
                {isUser ? (
                  <span>You</span>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5 text-purple-600" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                    <span className="text-gray-700 font-semibold">{session?.company} Interviewer</span>
                  </>
                )}
              </div>

              {/* Message Bubble with Rich Markdown & Code Formatting */}
              <div
                className={`max-w-[85%] rounded-2xl p-5 shadow-xs transition-all ${
                  isUser
                    ? 'bg-gray-900 text-white rounded-tr-none'
                    : 'bg-white text-gray-800 rounded-tl-none border border-gray-200/90 shadow-sm'
                }`}
              >
                <FormattedChatMessage content={msg.content} role={msg.role} />
              </div>
            </div>
          );
        })}

        {isAiTyping && (
          <div className="flex flex-col items-start">
            <div className="flex items-center gap-1.5 mb-1.5 px-1 text-xs text-gray-400 font-medium">
              <svg className="w-3.5 h-3.5 text-purple-600" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              <span className="text-gray-700 font-semibold">{session?.company} Interviewer</span>
            </div>
            <div className="bg-white rounded-2xl rounded-tl-none border border-gray-200/90 px-4 py-3 text-gray-500 shadow-sm flex items-center gap-2">
              <span className="flex gap-1">
                <span className="w-2 h-2 rounded-full bg-purple-600 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-2 h-2 rounded-full bg-purple-600 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-2 h-2 rounded-full bg-purple-600 animate-bounce" style={{ animationDelay: '300ms' }} />
              </span>
              <span className="text-xs font-medium text-gray-500">Evaluating & formulating response...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="bg-white p-4 border-t border-gray-200">
        {sendError && (
          <div className="mb-3 flex items-center justify-between gap-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-xl text-xs font-medium">
            <span>{sendError}</span>
            <button
              type="button"
              onClick={() => setSendError('')}
              className="text-red-500 hover:text-red-700 font-bold px-1"
            >
              ✕
            </button>
          </div>
        )}
        <form onSubmit={sendMessage} className="flex items-end gap-3">
          <button
            type="button"
            onClick={toggleListen}
            className={`h-11 w-11 rounded-xl flex items-center justify-center transition-all border shrink-0 cursor-pointer ${
              isListening 
                ? 'bg-red-500 border-red-600 animate-pulse text-white shadow-md' 
                : 'bg-gray-50 border-gray-200 text-gray-500 hover:text-gray-900 hover:bg-gray-100'
            }`}
            title="Use voice input (Toggle Speech Recognition)"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          </button>
          
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isListening ? "Listening... Speak your response" : "Type your answer or code... (Press Enter to send, Shift+Enter for new line)"}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition-colors font-normal resize-none leading-relaxed"
            />
          </div>
          
          <button
            type="submit"
            disabled={!input.trim() || isAiTyping}
            className="h-11 bg-gray-900 hover:bg-black text-white px-6 rounded-xl text-sm font-bold transition-all disabled:opacity-40 disabled:hover:bg-gray-900 shadow-sm shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <span>Send</span>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </button>
        </form>
      </div>
    </div>
  );
}
