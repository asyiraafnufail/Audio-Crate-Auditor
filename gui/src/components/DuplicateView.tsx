import { invoke } from "@tauri-apps/api/core";
import type { Messages } from "../i18n";
import type { DuplicateGroup } from "../types";

interface DuplicateViewProps {
  groups: DuplicateGroup[];
  t: Messages;
  onActionError: (message: string) => void;
}

export function DuplicateView({ groups, t, onActionError }: DuplicateViewProps) {
  if (groups.length === 0) {
    return (
      <div className="empty-panel">
        <h2>{t.dupEmptyTitle}</h2>
        <p>{t.dupEmptyDesc}</p>
      </div>
    );
  }

  return (
    <div className="dup-list">
      {groups.map((group) => (
        <article key={group.group_id} className="dup-group">
          <div className="dup-head">
            <span
              className={`status-tag ${
                group.kind === "Exact"
                  ? "status-Unreadable"
                  : "status-SuspectedUpscale"
              }`}
            >
              {group.kind === "Exact" ? t.dupExact : t.dupProbable}
            </span>
            <strong>{t.dupGroup(group.group_id)}</strong>
            <span className="dup-key">
              {group.kind === "Exact"
                ? `${group.match_key.slice(0, 16)}...`
                : group.match_key}
            </span>
          </div>
          <ul className="dup-files">
            {group.files.map((file) => (
              <li key={file} className="dup-file-row">
                <span className="dup-file-path">{file}</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void invoke("reveal_in_explorer", { path: file }).catch(
                      (err) => onActionError(String(err))
                    );
                  }}
                >
                  {t.revealExplorer}
                </button>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
