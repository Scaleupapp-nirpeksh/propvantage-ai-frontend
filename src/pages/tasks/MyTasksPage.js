// /tasks — the Tasks page, starting on "Mine" as a list.
import React from 'react';
import TaskListPage from './TaskListPage';

const MyTasksPage = () => <TaskListPage defaultWho="mine" defaultView="list" />;

export default MyTasksPage;
