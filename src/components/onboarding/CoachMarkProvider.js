import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import CoachMark, { findVisibleTarget } from './CoachMark';

const STORAGE_KEY = 'propvantage_coach_marks';

// How long to wait for a page to finish drawing before giving up on a target.
const FIRST_LOOK_MS = 800;
const LOOK_AGAIN_MS = 400;
const GIVE_UP_MS = 4000;

// Get completed flows from localStorage
const getCompletedFlows = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
  } catch {
    return {};
  }
};

// Save completed flow
const markFlowComplete = (flowId) => {
  try {
    const completed = getCompletedFlows();
    completed[flowId] = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
  } catch { /* private browsing: the tour may simply show again */ }
};

// Context
const CoachMarkContext = createContext({
  startFlow: () => {},
  stopFlow: () => {},
  resetFlow: () => {},
  resetAll: () => {},
  isFlowComplete: () => false,
  isActive: false,
});

export const useCoachMark = () => useContext(CoachMarkContext);

/**
 * CoachMarkProvider — wraps the app and runs one tour at a time.
 *
 * A tour can never hold the screen:
 *  - only steps whose target is on screen are shown; a tour with none does not start
 *    (and is not marked as seen, so it can show another day);
 *  - if a target goes away mid-tour, that step is passed over, and the tour ends
 *    when nothing is left;
 *  - Skip, the close button, a click outside and the Esc key all end it;
 *  - stopFlow() ends it without a trace (the layout calls it when the page changes).
 *
 * Usage:
 *   const { startFlow, stopFlow } = useCoachMark();
 *   useEffect(() => { startFlow('leads'); return stopFlow; }, []);
 */
const CoachMarkProvider = ({ children, flows = {} }) => {
  // { id, steps } — steps are only the ones that were on screen when the tour began.
  const [active, setActive] = useState(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [completedFlows, setCompletedFlows] = useState(getCompletedFlows);
  const timerRef = useRef(null);
  const activeRef = useRef(null);
  activeRef.current = active;
  const directionRef = useRef(1);

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => clearTimer, []);

  const isFlowComplete = useCallback(
    (flowId) => !!completedFlows[flowId],
    [completedFlows],
  );

  const startFlow = useCallback(
    (flowId, force = false) => {
      const flow = flows[flowId];
      const steps = flow?.steps || [];
      if (steps.length === 0 || (!force && isFlowComplete(flowId))) return;

      clearTimer();
      const startedAt = Date.now();
      // Pages load in pieces. Look until every target is there, or time is up,
      // then go with whichever targets are on screen.
      const look = () => {
        const onScreen = steps.filter((s) => findVisibleTarget(s.target));
        const timeUp = Date.now() - startedAt >= GIVE_UP_MS;
        if (onScreen.length < steps.length && !timeUp) {
          timerRef.current = setTimeout(look, LOOK_AGAIN_MS);
          return;
        }
        timerRef.current = null;
        if (onScreen.length === 0) return;
        directionRef.current = 1;
        setCurrentStep(0);
        setActive({ id: flowId, steps: onScreen });
      };
      timerRef.current = setTimeout(look, FIRST_LOOK_MS);
    },
    [flows, isFlowComplete],
  );

  // End the tour. `seen` records it so it does not start by itself again.
  const endFlow = useCallback((seen) => {
    clearTimer();
    const current = activeRef.current;
    if (current && seen) {
      markFlowComplete(current.id);
      setCompletedFlows(getCompletedFlows());
    }
    setActive(null);
    setCurrentStep(0);
  }, []);

  const stopFlow = useCallback(() => endFlow(false), [endFlow]);
  const handleSkip = useCallback(() => endFlow(true), [endFlow]);
  const handleComplete = useCallback(() => endFlow(true), [endFlow]);

  const total = active ? active.steps.length : 0;

  const handleNext = useCallback(() => {
    directionRef.current = 1;
    if (currentStep < total - 1) setCurrentStep(currentStep + 1);
    else endFlow(true);
  }, [currentStep, total, endFlow]);

  const handlePrev = useCallback(() => {
    directionRef.current = -1;
    if (currentStep > 0) setCurrentStep(currentStep - 1);
  }, [currentStep]);

  // The target of the step on show is no longer on screen: pass over it, in
  // the direction the person was going; turn round at the start; end when
  // nothing is left to show.
  const handleMissing = useCallback(() => {
    const current = activeRef.current;
    if (!current) return;
    const steps = current.steps.filter((_, i) => i !== currentStep);
    if (steps.length === 0) {
      endFlow(true);
      return;
    }
    const back = directionRef.current < 0 && currentStep > 0;
    setCurrentStep(Math.min(back ? currentStep - 1 : currentStep, steps.length - 1));
    setActive({ ...current, steps });
  }, [currentStep, endFlow]);

  // Esc always closes the tour.
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') endFlow(true); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, endFlow]);

  const resetFlow = useCallback((flowId) => {
    const completed = getCompletedFlows();
    delete completed[flowId];
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(completed)); } catch { /* not remembered */ }
    setCompletedFlows({ ...completed });
  }, []);

  const resetAll = useCallback(() => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* not remembered */ }
    setCompletedFlows({});
  }, []);

  const stepData = active ? active.steps[currentStep] : null;

  return (
    <CoachMarkContext.Provider
      value={{
        startFlow,
        stopFlow,
        resetFlow,
        resetAll,
        isFlowComplete,
        isActive: !!active,
      }}
    >
      {children}

      {stepData && (
        <CoachMark
          key={`${active.id}:${stepData.target}`}
          open
          target={stepData.target}
          title={stepData.title}
          description={stepData.description}
          placement={stepData.placement || 'bottom'}
          step={currentStep + 1}
          totalSteps={total}
          onNext={handleNext}
          onPrev={handlePrev}
          onSkip={handleSkip}
          onComplete={handleComplete}
          onMissing={handleMissing}
        />
      )}
    </CoachMarkContext.Provider>
  );
};

export default CoachMarkProvider;
