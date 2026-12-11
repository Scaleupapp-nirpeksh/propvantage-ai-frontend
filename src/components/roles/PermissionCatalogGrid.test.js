import React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import PermissionCatalogGrid from './PermissionCatalogGrid';

const group = (module, actions) => ({
  module,
  label: module,
  permissions: actions.map((action) => ({ key: `${module}:${action}`, action, label: action })),
});

const catalog = [
  group('leads', ['view', 'create', 'update', 'delete', 'assign']),
  group('sales', ['view', 'create', 'cancel']),
];

const chooseLevel = (areaName, levelName) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: `Access to ${areaName}` }));
  fireEvent.click(within(screen.getByRole('listbox')).getByText(levelName));
};

describe('PermissionCatalogGrid', () => {
  it('shows one row per area with its level, and no tick-boxes until a row is opened', () => {
    render(
      <PermissionCatalogGrid
        catalog={catalog}
        selectedPermissions={['leads:view']}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('Leads')).toBeInTheDocument();
    expect(screen.getByText('Bookings and cost sheets')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Access to Leads' })).toHaveTextContent('Can view');
    expect(screen.getByRole('combobox', { name: 'Access to Bookings and cost sheets' })).toHaveTextContent('No access');
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('sets a whole area with one choice and keeps permissions it does not know', () => {
    const onChange = jest.fn();
    render(
      <PermissionCatalogGrid
        catalog={catalog}
        selectedPermissions={['legacy:thing', 'sales:view']}
        onChange={onChange}
      />,
    );
    chooseLevel('Leads', 'Can view and change');
    expect(onChange).toHaveBeenCalledWith([
      'legacy:thing', 'sales:view', 'leads:view', 'leads:create', 'leads:update', 'leads:assign',
    ]);
    expect(screen.getByText(/1 permission that is not on this list/)).toBeInTheDocument();
  });

  it('opens a row to tick single permissions and shows Custom when they match no level', () => {
    const onChange = jest.fn();
    render(
      <PermissionCatalogGrid
        catalog={catalog}
        selectedPermissions={['leads:view', 'leads:delete']}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Access to Leads' })).toHaveTextContent('Custom (2 of 5)');
    fireEvent.click(screen.getAllByRole('button', { name: 'Fine-tune' })[0]);
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
    fireEvent.click(screen.getByLabelText('Add leads'));
    expect(onChange).toHaveBeenCalledWith(['leads:view', 'leads:delete', 'leads:create']);
  });

  it('read-only: shows levels as text with nothing to change', () => {
    render(<PermissionCatalogGrid catalog={catalog} selectedPermissions={['leads:view']} readOnly />);
    expect(screen.getByText('Can view')).toBeInTheDocument();
    expect(screen.getByText('No access')).toBeInTheDocument();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('View leads')).toBeInTheDocument();
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });
});
