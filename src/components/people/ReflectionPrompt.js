import React, { useState, useEffect } from 'react';
import { Alert, Button, IconButton } from '@mui/material';
import { Close } from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';
import { peopleAPI } from '../../services/api';

// A quiet reminder to write the weekly note. It appears only on the home
// screens, can be closed for the day, and never uses week numbers.
const HOME_PATHS = ['/', '/today', '/ask', '/workspace'];
const DISMISS_KEY = 'pv.reflectionHiddenOn';
const todayKey = () => new Date().toISOString().slice(0, 10);

// "2026-W50" -> "7 to 13 December"
const weekRange = (isoWeek) => {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(isoWeek || '');
  if (!m) return null;
  const jan4 = new Date(Date.UTC(Number(m[1]), 0, 4));
  const monday = new Date(jan4);
  monday.setUTCDate(jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7) + (Number(m[2]) - 1) * 7);
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const month = (d) => d.toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' });
  const sameMonth = monday.getUTCMonth() === sunday.getUTCMonth();
  return `${monday.getUTCDate()}${sameMonth ? '' : ` ${month(monday)}`} to ${sunday.getUTCDate()} ${month(sunday)}`;
};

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

  const range = weekRange(status.isoWeek);
  const hide = () => {
    setHidden(true);
    try { localStorage.setItem(DISMISS_KEY, todayKey()); } catch { /* not remembered */ }
  };

  return (
    <Alert
      severity="info"
      action={
        <>
          <Button color="inherit" size="small" onClick={() => navigate('/people/me')} sx={{ textTransform: 'none', fontWeight: 700 }}>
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
