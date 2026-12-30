import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Upload } from "lucide-react";
import { useI18n } from "./i18n";
import type { RestoreArchive, RestoreProgress } from "./restoreBackup";

export function BackupRestorePanel({ busy, onBusy, onComplete }: {
  busy: boolean; onBusy: (busy: boolean) => void; onComplete: () => void;
}) {
  const { t, uiMessage } = useI18n();
  const archiveRef = useRef<RestoreArchive | null>(null);
  const [archive, setArchive] = useState<RestoreArchive | null>(null);
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState<RestoreProgress | null>(null);
  useEffect(() => () => {
    void archiveRef.current?.close();
  }, []);

  async function selectZip(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file || busy) return;
    onBusy(true);
    setMessage("Reading ZIP…");
    setProgress(null);
    setArchive(null);
    try {
      await archiveRef.current?.close();
      archiveRef.current = null;
      const { readBackupZip } = await import("./restoreBackup");
      const extracted = await readBackupZip(file);
      archiveRef.current = extracted;
      setArchive(extracted);
      setMessage("");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Could not read the backup ZIP.");
    } finally { onBusy(false); }
  }

  async function startRestore() {
    if (!archive || busy) return;
    onBusy(true);
    setMessage("Restoring backup…");
    setProgress(null);
    try {
      const { restoreBackup } = await import("./restoreBackup");
      const result = await restoreBackup(archive, setProgress);
      setMessage(result.partial ? "Restore finished. Some data was not restored." : "Additive restore completed.");
    } catch {
      setMessage("Restore was interrupted. You can retry with the same ZIP.");
    } finally {
      onComplete();
      onBusy(false);
    }
  }

  return <div className="import-content restore-backup">
    <h3 className="section-icon"><Upload size={15} strokeWidth={2} aria-hidden="true" />{t("Restore from MyKeep backup")}</h3>
    <p>{t("Existing data will not be deleted or overwritten.")}</p>
    <label className="upload-label">
      <Upload size={15} strokeWidth={2} aria-hidden="true" />{t("Choose a MyKeep backup ZIP")}
      <input type="file" accept=".zip,application/zip" disabled={busy} onChange={selectZip} />
    </label>
    {archive && <>
      <p>{t("In backup: {0} notes / {1} labels / {2} groups / {3} attachments", {
        0: archive.manifest.notes.length, 1: archive.manifest.memberships.length,
        2: archive.manifest.groups.length, 3: archive.attachmentTotal,
      })}</p>
      {archive.missingAttachments > 0 && <p>{t("Missing attachments: {0}. The notes can still be restored.", { 0: archive.missingAttachments })}</p>}
      <button type="button" className="primary" disabled={busy} onClick={() => void startRestore()}>{t("Start additive restore")}</button>
    </>}
    {message && <p role="status">{uiMessage(message)}</p>}
    {progress && <div className="restore-results" aria-live="polite">
      <p>{t("Notes")}: {progress.notes.done} / {progress.notes.total}<br />
        {t("Added: {0} / Already exists: {1} / Failed: {2}", { 0: progress.notes.added, 1: progress.notes.skipped, 2: progress.notes.failed })}</p>
      <p>{t("Labels added: {0} / Groups added: {1} / Reused: {2} / Failed: {3}", {
        0: progress.labels.added, 1: progress.groups.added, 2: progress.labels.skipped + progress.groups.skipped,
        3: progress.labels.failed + progress.groups.failed,
      })}</p>
      <p>{t("Images / attachments")}: {progress.attachments.done} / {progress.attachments.total}<br />
        {t("Restored: {0} / Skipped: {1} / Failed: {2}", {
          0: progress.attachments.added, 1: progress.attachments.skipped, 2: progress.attachments.failed,
        })}<br />
        {t("Missing from ZIP: {0} / Withheld because note identity could not be verified: {1}", { 0: progress.attachments.missing, 1: progress.attachments.blocked })}</p>
      <p>{t("Conflicts preserving existing data: {0} / Removed from Trash: {1} / Card image restore failures: {2}", {
        0: progress.conflicts, 1: progress.trashReset, 2: progress.imageFailed,
      })}</p>
      {progress.imageFailed > 0 && <p>{t("For safety, a card image may remain set to Auto. You can select it again in the note editor after restore.")}</p>}
    </div>}
    <div className="restore-hints">
      <p className="restore-hint">{t("You can retry the same ZIP. Existing note IDs are not duplicated; missing attachments are added only when the note identity is verified.")}</p>
      <p className="restore-hint">{t("External preview images are restored as URLs only. Their image files are not included in the ZIP.")}</p>
    </div>
  </div>;
}
