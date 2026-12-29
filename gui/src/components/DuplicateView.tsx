import { invoke } from "@tauri-apps/api/core";
import type { DuplicateGroup } from "../types";

interface DuplicateViewProps {
  groups: DuplicateGroup[];
  onActionError: (message: string) => void;
}

export function DuplicateView({ groups, onActionError }: DuplicateViewProps) {
  if (groups.length === 0) {
    return (
      <div className="empty-panel">
        <h2>Tidak ada duplikat ditemukan</h2>
        <p>
          Semua file yang dipindai memiliki hash BLAKE3 unik dan tidak ada
          kecocokan nama/tag dengan durasi berdekatan.
        </p>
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
              {group.kind === "Exact" ? "Exact (BLAKE3)" : "Probable"}
            </span>
            <strong>Grup {group.group_id}</strong>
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
                  Buka di Explorer
                </button>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
