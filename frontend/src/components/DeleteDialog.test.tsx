import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContactDetail, DealDetail, OrganizationDetail } from '../api/types';
import { contact, organization, renderWithData, SAMPLE_DATA_WHO, stubFetch } from '../test/render';
import { DeleteDialog } from './DeleteDialog';

afterEach(() => vi.unstubAllGlobals());

const orgDetail = (dealCount: number, contactCount: number): OrganizationDetail => ({
  ...organization(1, 'Harbor Point Logistics', { deal_count: dealCount, contact_count: contactCount }),
  expected_revenue: 0,
  won_value_12m: 0,
  contacts: [],
  deals: [],
  ...SAMPLE_DATA_WHO,
});

const contactDetail = (deals: number, activities: number): ContactDetail => ({
  ...contact(10, 'Dana Ruiz', 1, { deal_count: deals, activity_count: activities }),
  deals: [],
  ...SAMPLE_DATA_WHO,
});

const dealDetail = (activities: number, changes: number): DealDetail => ({
  id: 5,
  name: 'Harbor Point: annual subscription',
  organization_id: 1,
  organization_name: 'Harbor Point Logistics',
  contact_id: null,
  contact_name: null,
  stage: 'proposal',
  value: 48_500,
  probability: 50,
  close_date: '2026-12-18',
  position: 0,
  expected_revenue: 24_250,
  late: false,
  activity_count: activities,
  stage_change_count: changes,
  ...SAMPLE_DATA_WHO,
});

const text = () => screen.getByRole('alertdialog').textContent;

describe('DeleteDialog', () => {
  it('blocks an organization with deals and offers only Close', () => {
    renderWithData(
      <DeleteDialog target={{ kind: 'organization', id: 1, name: 'Harbor Point Logistics' }} onClose={vi.fn()} />,
      [[['organizations', 1], orgDetail(4, 3)]],
    );
    expect(text()).toContain(
      'Harbor Point Logistics has 4 deals. Move them to another organization or delete them first, then delete Harbor Point Logistics.',
    );
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(text()).not.toContain("can't be undone");
  });

  it('keeps an organization without deals and its contacts', () => {
    renderWithData(
      <DeleteDialog target={{ kind: 'organization', id: 1, name: 'Harbor Point Logistics' }} onClose={vi.fn()} />,
      [[['organizations', 1], orgDetail(0, 3)]],
    );
    expect(text()).toContain('Delete Harbor Point Logistics?');
    expect(text()).toContain('Its 3 contacts will be kept, with no organization.');
    expect(text()).toContain("This can't be undone.");
  });

  it('words a contact with real counts', () => {
    renderWithData(<DeleteDialog target={{ kind: 'contact', id: 10, name: 'Dana Ruiz' }} onClose={vi.fn()} />, [
      [['contacts', 10], contactDetail(2, 6)],
    ]);
    expect(text()).toContain('Delete Dana Ruiz?');
    expect(text()).toContain('Their 2 deals will be kept, with no main contact.');
    expect(text()).toContain('Their 6 activities will be deleted.');
  });

  it('words a deal with real counts', () => {
    renderWithData(
      <DeleteDialog target={{ kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' }} onClose={vi.fn()} />,
      [[['deals', 5], dealDetail(5, 3)]],
    );
    expect(text()).toContain('Delete Harbor Point: annual subscription?');
    expect(text()).toContain('Its 5 activities and 3 stage changes will be deleted.');
  });

  it('words an activity by its type and date', () => {
    renderWithData(
      <DeleteDialog
        target={{ kind: 'activity', id: 7, type: 'call', at: new Date(2026, 11, 2, 10, 0).toISOString() }}
        onClose={vi.fn()}
      />,
    );
    expect(text()).toContain('Delete this call from Dec 2?');
    expect(text()).toContain("This can't be undone.");
  });

  it('leaves out a line whose count is zero', () => {
    renderWithData(<DeleteDialog target={{ kind: 'contact', id: 10, name: 'Dana Ruiz' }} onClose={vi.fn()} />, [
      [['contacts', 10], contactDetail(0, 1)],
    ]);
    expect(text()).not.toContain('deal');
    expect(text()).toContain('Their 1 activity will be deleted.');
  });

  it('leaves out zero counts for a deal and an organization', () => {
    const { unmount } = renderWithData(
      <DeleteDialog target={{ kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' }} onClose={vi.fn()} />,
      [[['deals', 5], dealDetail(0, 2)]],
    );
    expect(text()).toContain('Its 2 stage changes will be deleted.');
    expect(text()).not.toContain('activit');
    unmount();
    renderWithData(
      <DeleteDialog target={{ kind: 'organization', id: 1, name: 'Harbor Point Logistics' }} onClose={vi.fn()} />,
      [[['organizations', 1], orgDetail(0, 0)]],
    );
    expect(text()).toContain('Delete Harbor Point Logistics?');
    expect(text()).not.toContain('contact');
  });

  it('starts with focus on Cancel', async () => {
    renderWithData(<DeleteDialog target={{ kind: 'contact', id: 10, name: 'Dana Ruiz' }} onClose={vi.fn()} />, [
      [['contacts', 10], contactDetail(2, 6)],
    ]);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus());
  });

  it('keeps focus on its button when the counts arrive and the delete is blocked', async () => {
    let answer = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            answer = () =>
              resolve(
                new Response(JSON.stringify(orgDetail(4, 3)), {
                  status: 200,
                  headers: { 'Content-Type': 'application/json' },
                }),
              );
          }),
      ),
    );
    renderWithData(
      <DeleteDialog target={{ kind: 'organization', id: 1, name: 'Harbor Point Logistics' }} onClose={vi.fn()} />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus());
    answer();
    expect(await screen.findByRole('button', { name: 'Close' })).toHaveFocus();
  });

  it('deletes when Delete is pressed', async () => {
    const calls = stubFetch(() => ({}));
    const onClose = vi.fn();
    const onDeleted = vi.fn();
    renderWithData(
      <DeleteDialog
        target={{ kind: 'deal', id: 5, name: 'Harbor Point: annual subscription' }}
        onClose={onClose}
        onDeleted={onDeleted}
      />,
      [[['deals', 5], dealDetail(1, 1)]],
    );
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalled());
    expect(calls).toEqual([{ method: 'DELETE', path: '/deals/5', body: undefined }]);
    expect(onClose).toHaveBeenCalled();
  });
});
