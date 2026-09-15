import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { apiFetch } from '../lib/api';

interface UserResume {
  id: string;
  fileName: string;
  uploadedAt: string;
  atsScore: number | null;
}

export default function InterviewSetup() {
  const navigate = useNavigate();
  const location = useLocation();
  const initialResumeId = location.state?.resumeId || ''; 

  const [resumes, setResumes] = useState<UserResume[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>(initialResumeId);
  const [loadingResumes, setLoadingResumes] = useState<boolean>(true);

  const [formData, setFormData] = useState({
    company: '',
    role: '',
    difficulty: 'Medium',
    type: 'Behavioral',
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchResumes();
  }, []);

  const fetchResumes = async () => {
    try {
      setLoadingResumes(true);
      const data = await apiFetch('resume');
      const list: UserResume[] = data?.resumes || [];
      setResumes(list);

      // If user came without a preselected resumeId, pick the latest one by default if available
      if (!initialResumeId && list.length > 0) {
        setSelectedResumeId(list[0]?.id || '');
      }
    } catch (err) {
      console.error('Failed to load user resumes:', err);
    } finally {
      setLoadingResumes(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.company || !formData.role) return;

    try {
      setLoading(true);
      const res = await apiFetch('interview/setup', {
        method: 'POST',
        body: JSON.stringify({ 
          ...formData, 
          resumeId: selectedResumeId || null 
        }),
      });
      // Redirect to the actual interview chat room
      navigate(`/interview/${res.id}`);
    } catch (error) {
      console.error(error);
      alert('Error: ' + (error instanceof Error ? error.message : JSON.stringify(error)));
    } finally {
      setLoading(false);
    }
  };

  const selectedResume = resumes.find(r => r.id === selectedResumeId);

  return (
    <div className="max-w-2xl mx-auto py-12 px-4">
      <h1 className="text-3xl font-extrabold mb-8 text-gray-900">
        Configure Mock Interview
      </h1>
      
      <div className="bg-white border border-gray-100 rounded-2xl p-8 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* Resume Selection Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-bold text-gray-700">
                Choose Resume for Interview
              </label>
              {selectedResume && (
                <span className="text-xs font-semibold px-2.5 py-1 bg-green-50 text-green-700 border border-green-200 rounded-md">
                  ✓ Resume Linked
                </span>
              )}
            </div>

            {loadingResumes ? (
              <div className="text-sm text-gray-400 py-2">Loading your uploaded resumes...</div>
            ) : resumes.length === 0 ? (
              <div className="text-sm text-gray-500 bg-gray-50 border border-gray-200 rounded-xl p-3">
                No resumes uploaded yet. You can still practice generic interviews, or upload a resume on the Dashboard to get tailored questions!
              </div>
            ) : (
              <div>
                <select
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition-colors font-medium text-sm"
                >
                  <option value="">-- Practice without a resume (Generic questions) --</option>
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fileName} {r.atsScore !== null ? `(ATS: ${r.atsScore}%)` : ''} • Uploaded {new Date(r.uploadedAt).toLocaleDateString()}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-2">
                  LangChain vector search will extract your real projects and tech stack from this resume to challenge you during the interview.
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-2">Target Company</label>
            <input
              required
              type="text"
              placeholder="e.g. Google, Amazon, Stripe..."
              value={formData.company}
              onChange={(e) => setFormData({ ...formData, company: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition-colors font-medium"
            />
            <p className="text-xs text-gray-500 mt-1">
              MCP will query live LeetCode/Glassdoor intelligence for this company.
            </p>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-2">Target Role</label>
            <input
              required
              type="text"
              placeholder="e.g. Frontend Engineer, Fullstack, SDE..."
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value })}
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition-colors font-medium"
            />
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Difficulty</label>
              <select
                value={formData.difficulty}
                onChange={(e) => setFormData({ ...formData, difficulty: e.target.value })}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition-colors font-medium"
              >
                <option value="Easy">Easy (Entry Level)</option>
                <option value="Medium">Medium (Mid Level)</option>
                <option value="Hard">Hard (Senior)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-2">Interview Type</label>
              <select
                value={formData.type}
                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 focus:outline-none focus:border-gray-900 focus:ring-1 focus:ring-gray-900 transition-colors font-medium"
              >
                <option value="Behavioral">Behavioral / HR</option>
                <option value="Technical">Technical (Concepts)</option>
                <option value="System Design">System Design</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-gray-900 hover:bg-black text-white font-bold py-3.5 rounded-xl transition-all shadow-sm hover:-translate-y-0.5 mt-4 disabled:opacity-50 disabled:hover:translate-y-0 disabled:shadow-none"
          >
            {loading ? 'Setting up...' : 'Start Interview'}
          </button>
        </form>
      </div>
    </div>
  );
}
