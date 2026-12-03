import { Button } from '@/components/common/Button';
import { suppliers as t } from '@/locales/he/suppliers';
import { moderateSupplierAction } from '@/server/admin/suppliers/actions';
import { TextField } from './TextField';

type Props = {
  id: string;
  version: number;
} & (
  | { action: 'archive' }
  | { action: 'revert'; revision: number }
  | { action: 'hide'; revision: number; replacementOptions?: number[] }
);

export function VendorModerationForm(props: Props) {
  const fieldId = `vendor-reason-${props.action}-${props.action === 'archive' ? props.version : props.revision}`;
  return (
    <details className="min-w-0 rounded-tile bg-fill px-3">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-tint-ink">
        {t.admin.actions[props.action]}
      </summary>
      <form action={moderateSupplierAction} className="grid gap-3 pb-3">
        <input type="hidden" name="id" value={props.id} />
        <input type="hidden" name="version" value={props.version} />
        <input type="hidden" name="action" value={props.action} />
        {props.action !== 'archive' && <input type="hidden" name="revision" value={props.revision} />}
        {props.action === 'hide' && props.replacementOptions !== undefined && (
          <label className="grid gap-1.5 text-subhead font-semibold">
            {t.admin.replacement}
            <select name="replacement" required defaultValue="" className="min-h-12 rounded-tile bg-card px-3 text-body">
              <option value="" disabled>{t.admin.choose}</option>
              <option value="archive">{t.admin.archiveInstead}</option>
              {props.replacementOptions.map((revision) => (
                <option key={revision} value={revision}>{t.admin.revisionLabel(revision)}</option>
              ))}
            </select>
          </label>
        )}
        <TextField id={fieldId} name="reason" label={t.admin.reason} required maxLength={400} />
        <Button type="submit" variant="primary">{t.admin.confirm[props.action]}</Button>
      </form>
    </details>
  );
}
