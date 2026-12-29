import type { DuplicateGroup } from "../types";

interface DuplicateViewProps {
  groups: DuplicateGroup[];
}

export function DuplicateView({ groups }: DuplicateViewProps) {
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
              <li key={file}>{file}</li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
