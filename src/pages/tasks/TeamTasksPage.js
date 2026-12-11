// /tasks/team — the Tasks page, starting on "By person" as a list.
import React from 'react';
import TaskListPage from './TaskListPage';

const TeamTasksPage = () => <TaskListPage defaultWho="person" defaultView="list" />;

export default TeamTasksPage;
