// File: src/pages/reports/useReportAgent.js
// Conversation state for the report agent. Sends each user turn to the backend agent
// and applies the returned { reply, definition, previewBlocks }. Mirrors useCopilotChat.
import { useState, useCallback, useRef } from 'react';
import { reportAgentAPI, reportAPI } from '../../services/api';

const EMPTY_DEFINITION = { name: '', scope: { mode: 'portfolio' }, theme: { preset: 'clean' }, blocks: [] };

const useReportAgent = (initialDefinition) => {
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);        // { role: 'user'|'assistant', content }
  const [definition, setDefinition] = useState(initialDefinition || EMPTY_DEFINITION);
  const [previewBlocks, setPreviewBlocks] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  // Monotonic token so a slow preview response can't overwrite a newer one (or the agent's blocks).
  const previewSeq = useRef(0);

  const sendMessage = useCallback(async (text) => {
    const trimmed = (text || '').trim();
    if (!trimmed || isLoading) return;
    setError(null);
    setMessages((m) => [...m, { role: 'user', content: trimmed }]);
    setIsLoading(true);
    try {
      const res = await reportAgentAPI.message({ sessionId, message: trimmed, definition });
      const data = res.data?.data || {};
      if (data.sessionId) setSessionId(data.sessionId);
      if (data.definition) setDefinition(data.definition);
      if (Array.isArray(data.previewBlocks)) {
        previewSeq.current += 1;           // the agent's blocks are authoritative — invalidate any in-flight repreview
        setPreviewBlocks(data.previewBlocks);
      }
      setMessages((m) => [...m, { role: 'assistant', content: data.reply || '' }]);
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong.');
      const status = err.response?.status;
      let reply = 'We could not do that just now. Check your internet and try again.';
      // 503 = describing a report in words is not set up on the server.
      if (status === 503) reply = 'Describing a report in words is not switched on for your company yet. Use “Build it yourself” under More options instead.';
      else if (status === 403) reply = 'You do not have permission to set up reports. Ask your admin.';
      else if (!err.response) reply = 'This is taking too long or the internet dropped. Wait a moment and send it again.';
      setMessages((m) => [...m, { role: 'assistant', content: reply }]);
    } finally {
      setIsLoading(false);
    }
  }, [sessionId, isLoading, definition]);

  const repreview = useCallback(async (defOverride) => {
    const seq = (previewSeq.current += 1);
    try {
      const d = defOverride || definition;
      const res = await reportAPI.preview(d);
      const blocks = res.data?.data?.blocks;
      // Only apply if this is still the latest preview request (no newer edit/turn has landed).
      if (seq === previewSeq.current && Array.isArray(blocks)) setPreviewBlocks(blocks);
    } catch (_err) { /* leave the canvas as-is on a transient preview error */ }
  }, [definition]);

  return { sessionId, messages, definition, previewBlocks, isLoading, error, sendMessage, setDefinition, repreview };
};

export default useReportAgent;
