/* Delete always asks first and says what happens to the linked records. The
   counts are real (the record is fetched when the dialog opens), and a line is
   left out when its count is zero. Focus starts on Cancel. */

import { AlertDialog } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '../api/client';
import { useContact, useDeal, useDeleteActivity, useDeleteRecord, useOrganization } from '../api/hooks';
import type { ActivityType, ContactDetail, DealDetail, OrganizationDetail } from '../api/types';
import { formatDate, localDay, plural } from '../lib/format';
import { useToday } from '../lib/meta';
import styles from './DeleteDialog.module.css';

export type DeleteTarget =
  | { kind: 'organization'; id: number; name: string }
  | { kind: 'contact'; id: number; name: string }
  | { kind: 'deal'; id: number; name: string }
  | { kind: 'activity'; id: number; type: ActivityType; at: string };

interface Props {
  target: DeleteTarget;
  onClose: () => void;
  onDeleted?: () => void;
}

export function organizationWording(org: Pick<OrganizationDetail, 'name' | 'contact_count' | 'deal_count'>) {
  if (org.deal_count > 0) {
    const them = org.deal_count === 1 ? 'it' : 'them';
    return {
      blocked: true,
      lines: [
        `${org.name} has ${plural(org.deal_count, 'deal')}. Move ${them} to another organization or delete ${them} first, then delete ${org.name}.`,
      ],
    };
  }
  const lines = [`Delete ${org.name}?`];
  if (org.contact_count > 0) lines.push(`Its ${plural(org.contact_count, 'contact')} will be kept, with no organization.`);
  return { blocked: false, lines };
}

export function contactWording(contact: Pick<ContactDetail, 'name' | 'deal_count' | 'activity_count'>) {
  const lines = [`Delete ${contact.name}?`];
  if (contact.deal_count > 0) lines.push(`Their ${plural(contact.deal_count, 'deal')} will be kept, with no main contact.`);
  if (contact.activity_count > 0) lines.push(`Their ${plural(contact.activity_count, 'activity', 'activities')} will be deleted.`);
  return { blocked: false, lines };
}

export function dealWording(deal: Pick<DealDetail, 'name' | 'activity_count' | 'stage_change_count'>) {
  const lines = [`Delete ${deal.name}?`];
  const parts = [];
  if (deal.activity_count > 0) parts.push(plural(deal.activity_count, 'activity', 'activities'));
  if (deal.stage_change_count > 0) parts.push(plural(deal.stage_change_count, 'stage change'));
  if (parts.length) lines.push(`Its ${parts.join(' and ')} will be deleted.`);
  return { blocked: false, lines };
}

export function DeleteDialog({ target, onClose, onDeleted }: Props) {
  const today = useToday();
  const isRecord = target.kind !== 'activity';
  const recordId = target.id;
  const org = useOrganization(recordId, target.kind === 'organization');
  const contact = useContact(recordId, target.kind === 'contact');
  const deal = useDeal(recordId, target.kind === 'deal');
  const removeRecord = useDeleteRecord(isRecord ? target.kind : 'deal', recordId);
  const removeActivity = useDeleteActivity();
  const [busy, setBusy] = useState(false);

  let wording: { blocked: boolean; lines: string[] } | null = null;
  let noun = 'Activity';
  if (target.kind === 'organization' && org.data) wording = organizationWording(org.data);
  if (target.kind === 'contact' && contact.data) wording = contactWording(contact.data);
  if (target.kind === 'deal' && deal.data) wording = dealWording(deal.data);
  if (target.kind === 'activity') {
    wording = { blocked: false, lines: [`Delete this ${target.type} from ${formatDate(localDay(target.at), today, { short: true })}?`] };
  } else {
    noun = { organization: 'Organization', contact: 'Contact', deal: 'Deal' }[target.kind];
  }

  const confirm = async () => {
    setBusy(true);
    try {
      if (target.kind === 'activity') await removeActivity.mutateAsync(target.id);
      else await removeRecord.mutateAsync();
      toast.success(`${noun} deleted`);
      onClose();
      onDeleted?.();
    } catch (error) {
      setBusy(false);
      toast.error(errorMessage(error));
    }
  };

  const title = wording?.blocked ? `Can't delete ${'name' in target ? target.name : ''}` : `Delete ${noun.toLowerCase()}`;
  let body: ReactNode = <p className={styles.line}>Checking what's linked to it.</p>;
  if (wording) {
    body = wording.lines.map((line) => (
      <p key={line} className={styles.line}>
        {line}
      </p>
    ));
  }

  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay}>
          <AlertDialog.Content className={styles.content}>
            <AlertDialog.Title className={styles.title}>{title}</AlertDialog.Title>
            <AlertDialog.Description asChild>
              <div className={styles.body}>
                {body}
                {wording && !wording.blocked ? <p className={styles.warning}>This can't be undone.</p> : null}
              </div>
            </AlertDialog.Description>
            <div className={styles.footer}>
              {wording?.blocked ? (
                <AlertDialog.Cancel className="btn btn-secondary">Close</AlertDialog.Cancel>
              ) : (
                <>
                  <AlertDialog.Cancel className="btn btn-secondary">Cancel</AlertDialog.Cancel>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={!wording || busy}
                    onClick={() => void confirm()}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          </AlertDialog.Content>
        </AlertDialog.Overlay>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
