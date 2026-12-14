import { templateChecklist, templateSubTasks, templatePayloadParts } from './templateFields';

describe('task template fields match the server', () => {
  test('saving sends checklist and subTasks with relativeDueDays', () => {
    const out = templatePayloadParts(
      [{ text: 'Collect cheque' }, 'Send receipt', { text: '  ' }],
      [{ title: ' Call buyer ', priority: 'High', relativeDueDays: 2 }, { title: '' }, { title: 'Old', dueDaysOffset: 3 }],
    );
    expect(out).toEqual({
      checklist: [{ text: 'Collect cheque', order: 0 }, { text: 'Send receipt', order: 1 }],
      subTasks: [
        { title: 'Call buyer', priority: 'High', relativeDueDays: 2, order: 0 },
        { title: 'Old', relativeDueDays: 3, order: 1 },
      ],
    });
    expect(out).not.toHaveProperty('checklistTemplate');
    expect(out).not.toHaveProperty('subTaskDefinitions');
  });

  test('reading takes the server fields (and the old names, if any)', () => {
    const t = { checklist: [{ text: 'A', order: 0 }], subTasks: [{ title: 'B', relativeDueDays: 4 }] };
    expect(templateChecklist(t)).toEqual([{ text: 'A', order: 0 }]);
    expect(templateSubTasks(t)).toEqual([{ title: 'B', relativeDueDays: 4 }]);
    expect(templateSubTasks({ subTaskDefinitions: [{ title: 'C', dueDaysOffset: 1 }] })).toEqual([{ title: 'C', relativeDueDays: 1 }]);
    expect(templateChecklist({})).toEqual([]);
  });
});
