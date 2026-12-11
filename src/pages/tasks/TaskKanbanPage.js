// /tasks/kanban — the Tasks page, starting on "Everyone" as a board.
import React from 'react';
import TaskListPage from './TaskListPage';

const TaskKanbanPage = () => <TaskListPage defaultWho="everyone" defaultView="board" />;

export default TaskKanbanPage;
