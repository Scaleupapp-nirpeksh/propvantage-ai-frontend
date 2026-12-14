// The task template fields as the server keeps them (models/taskTemplateModel.js):
//   checklist: [{ text, order }]
//   subTasks:  [{ title, description, category, priority, relativeDueDays, checklist, order, assigneeRole }]
// Older pages used checklistTemplate / subTaskDefinitions / dueDaysOffset,
// which the server does not know and silently dropped. Reading accepts both.

/** The template's checklist steps. */
export const templateChecklist = (t) => {
  const list = Array.isArray(t?.checklist) ? t.checklist : (Array.isArray(t?.checklistTemplate) ? t.checklistTemplate : []);
  return list.filter((item) => item && (typeof item === 'string' || item.text));
};

/** The template's smaller tasks, each with relativeDueDays. */
export const templateSubTasks = (t) => {
  const list = Array.isArray(t?.subTasks) ? t.subTasks : (Array.isArray(t?.subTaskDefinitions) ? t.subTaskDefinitions : []);
  return list.filter(Boolean).map((s) => {
    const { dueDaysOffset, ...rest } = s;
    return { ...rest, relativeDueDays: Number(s.relativeDueDays ?? dueDaysOffset ?? 0) || 0 };
  });
};

/** The checklist and smaller tasks to send when saving a template. */
export const templatePayloadParts = (checklist, subTasks) => ({
  checklist: (checklist || [])
    .map((item, idx) => ({ text: String(item?.text || item || '').trim(), order: idx }))
    .filter((item) => item.text),
  subTasks: (subTasks || [])
    .filter((s) => s?.title?.trim())
    .map((s, idx) => {
      const { dueDaysOffset, ...rest } = s;
      return {
        ...rest,
        title: s.title.trim(),
        relativeDueDays: Math.max(0, Number(s.relativeDueDays ?? dueDaysOffset ?? 0) || 0),
        order: idx,
      };
    }),
});
