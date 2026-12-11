import React, { useState, useEffect } from 'react';
import { Alert, Button, IconButton } from '@mui/material';
import { Close } from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import { peopleAPI } from '../../services/api';
import { weekRange } from './weekDates';

// A quiet reminder to write the weekly note. It appears only on the home
// screens, can be closed for the day, and never uses week numbers.
const HOME_PATHS = ['/', '/today', '/ask', '/workspace'];
const DISMISS_KEY = 'pv.reflectionHiddenOn';
const todayKey = () => new Date().toISOString().slice(0, 10);

const ReflectionPrompt = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [status, setStatus] = useState(null);
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === todayKey(); } catch { return false; }
  });

  useEffect(() => {
    peopleAPI.reflectionCurrent()
      .then(r => setStatus(r.data?.data || r.data))
      .catch(() => {});
  }, []);

  if (!status || status.status === 'submitted' || hidden) return null;
  if (!HOME_PATHS.includes(pathname)) return null;

  const range = weekRange(status); // "7 to 13 Dec"
  const hide = () => {
    setHidden(true);
    try { localStorage.setItem(DISMISS_KEY, todayKey()); } catch { /* not remembered */ }
  };

  return (
    <Alert
      severity="info"
      action={
        <>
          <Button color="inherit" size="small" onClick={() => navigate('/people/me?tab=note')} sx={{ textTransform: 'none', fontWeight: 700 }}>
            Write it now
          </Button>
          <IconButton color="inherit" size="small" aria-label="Hide until tomorrow" onClick={hide}>
            <Close fontSize="small" />
          </IconButton>
        </>
      }
      sx={{ mb: 2, borderRadius: 2 }}
    >
      {status.overdue
        ? `Your weekly note${range ? ` for ${range}` : ''} is still to be written.`
        : `Please write your weekly note${range ? ` for ${range}` : ''}.`}
    </Alert>
  );
};

export default ReflectionPrompt;
