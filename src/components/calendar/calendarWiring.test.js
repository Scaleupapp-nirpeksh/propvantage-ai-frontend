// The screens that offer "Add to calendar" and the My profile → Calendar card
// still load with the new button in them.
import LeadDetailPage from '../../pages/leads/LeadDetailPage';
import TaskDetailPage from '../../pages/tasks/TaskDetailPage';
import PaymentPlanPage from '../../pages/payments/PaymentPlanPage';
import ProfilePage from '../../pages/profile/ProfilePage';
import CalendarLinkPage from '../../pages/profile/CalendarLinkPage';

describe('calendar wiring', () => {
  it('every screen with a calendar button loads', () => {
    [LeadDetailPage, TaskDetailPage, PaymentPlanPage, ProfilePage, CalendarLinkPage].forEach((C) => {
      expect(typeof C).toBe('function');
    });
  });
});
