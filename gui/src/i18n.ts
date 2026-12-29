export type Locale = "en" | "id";

export interface Messages {
  appSubtitle: string;
  modeAuditor: string;
  modeSpectrogram: string;
  cutoffLabel: string;
  threadsLabel: string;
  threadsAuto: string;
  selectFolder: string;
  selectAudioFile: string;
  rescan: string;
  exportCsv: string;
  exportJson: string;
  darkMode: string;
  lightMode: string;
  darkModeAria: string;
  lightModeAria: string;
  langToggleAria: string;
  close: string;
  exportSaved: (path: string) => string;
  scanningTitle: string;
  countingFiles: string;
  emptyAuditorTitle: string;
  emptyAuditorDesc: string;
  emptyAuditorBtn: string;
  supportedFormats: string;
  emptyFolderTitle: string;
  emptyFolderDesc: (path: string) => string;
  chooseAnotherFolder: string;
  dragOverlayFolder: string;
  dragOverlayEither: string;
  dragOverlayFile: string;
  summaryTotal: string;
  summaryTrueLossless: string;
  summarySuspectedUpscale: string;
  summaryLowLossy: string;
  summaryUnreadable: string;
  summaryMissingTags: string;
  summaryDuplicates: string;
  summaryElapsed: string;
  tabTracks: (n: number) => string;
  tabDuplicates: (n: number) => string;
  searchPlaceholder: string;
  searchAria: string;
  filterAll: string;
  filterIssues: string;
  filterTrueLossless: string;
  filterUpscale: string;
  filterLowLossy: string;
  filterLossyOk: string;
  filterUnreadable: string;
  filterMissingTags: string;
  colFile: string;
  colStatus: string;
  colCutoff: string;
  colFormat: string;
  colDuration: string;
  colMissingTags: string;
  noFilterMatch: string;
  resetFilter: string;
  revealExplorer: string;
  copyPath: string;
  copied: string;
  copyFailed: string;
  openInSpectrogram: string;
  detailAria: string;
  closeDetailAria: string;
  artworkPresent: string;
  artworkMissing: string;
  tagsComplete: string;
  labelStatus: string;
  labelCutoff: string;
  labelPeak: string;
  labelClipping: string;
  clippedSamplesCount: (n: number) => string;
  clippingLabels: {
    Clean: string;
    Safe: string;
    Normal: string;
    Heavy: string;
  };
  labelArtist: string;
  labelTitle: string;
  labelBpmKey: string;
  labelArtwork: string;
  labelBitrate: string;
  labelSampleRate: string;
  labelDuration: string;
  labelSize: string;
  labelMissingTags: string;
  labelDuplicateGroup: string;
  labelLocation: string;
  spectrumTitle: string;
  spectrumUnavailable: string;
  dupEmptyTitle: string;
  dupEmptyDesc: string;
  dupExact: string;
  dupProbable: string;
  dupGroup: (id: number) => string;
  specEmptyTitle: string;
  specEmptyDesc: string;
  specLoading: string;
  specLoadingSub: (file: string) => string;
  specPaletteLabel: string;
  specPaletteClassic: string;
  specPaletteInferno: string;
  specPaletteGray: string;
  specShowCutoff: string;
  specChannelsMono: string;
  specChannelsStereo: string;
  specChannelsN: (n: number) => string;
  specHoverHint: string;
  specTime: string;
  specFreq: string;
  specLevel: string;
  statusLabels: {
    TrueLossless: string;
    SuspectedUpscale: string;
    LossyOk: string;
    LowQualityLossy: string;
    Unreadable: string;
  };
}

export const MESSAGES: Record<Locale, Messages> = {
  en: {
    appSubtitle: "Offline, read-only, no FFmpeg",
    modeAuditor: "Crate Auditor",
    modeSpectrogram: "Spectrogram",
    cutoffLabel: "Cutoff (Hz)",
    threadsLabel: "Threads",
    threadsAuto: "Auto",
    selectFolder: "Select Folder",
    selectAudioFile: "Select Audio File",
    rescan: "Rescan",
    exportCsv: "Export CSV",
    exportJson: "Export JSON",
    darkMode: "Dark",
    lightMode: "Light",
    darkModeAria: "Switch to dark mode",
    lightModeAria: "Switch to light mode",
    langToggleAria: "Switch language to Indonesian",
    close: "Close",
    exportSaved: (p) => `Report saved to: ${p}`,
    scanningTitle: "Scanning audio files...",
    countingFiles: "Counting files...",
    emptyAuditorTitle: "Select a crate folder to start auditing",
    emptyAuditorDesc:
      "Drag and drop a music folder into this window, or use the button below. Files are read locally without modifying or deleting originals.",
    emptyAuditorBtn: "Select Crate Folder",
    supportedFormats: "Supported formats: .flac .wav .aiff .aif .mp3 .m4a",
    emptyFolderTitle: "No supported audio files found",
    emptyFolderDesc: (p) =>
      `Folder ${p} does not contain .flac, .wav, .aiff, .aif, .mp3, or .m4a files.`,
    chooseAnotherFolder: "Choose Another Folder",
    dragOverlayFolder: "Drop folder to audit crate",
    dragOverlayEither: "Drop a folder to audit or an audio file for spectrogram",
    dragOverlayFile: "Drop audio file to inspect spectrogram",
    summaryTotal: "Total Files",
    summaryTrueLossless: "True Lossless",
    summarySuspectedUpscale: "Suspected Upscale",
    summaryLowLossy: "Low Quality Lossy",
    summaryUnreadable: "Unreadable",
    summaryMissingTags: "Missing Tags",
    summaryDuplicates: "Duplicate Groups",
    summaryElapsed: "Scan Time",
    tabTracks: (n) => `Tracks (${n})`,
    tabDuplicates: (n) => `Duplicates (${n})`,
    searchPlaceholder: "Search file name, artist, title, or missing tags...",
    searchAria: "Search tracks",
    filterAll: "All",
    filterIssues: "Issues",
    filterTrueLossless: "True Lossless",
    filterUpscale: "Upscale",
    filterLowLossy: "Low Lossy",
    filterLossyOk: "Lossy OK",
    filterUnreadable: "Unreadable",
    filterMissingTags: "Missing Tags",
    colFile: "File",
    colStatus: "Status",
    colCutoff: "Cutoff",
    colFormat: "Format",
    colDuration: "Duration",
    colMissingTags: "Missing Tags",
    noFilterMatch: "No tracks match the current filter.",
    resetFilter: "Reset Filter",
    revealExplorer: "Reveal in Explorer",
    copyPath: "Copy Path",
    copied: "Copied",
    copyFailed: "Failed to copy path to clipboard.",
    openInSpectrogram: "Open in Spectrogram",
    detailAria: "Track details",
    closeDetailAria: "Close detail panel",
    artworkPresent: "Present",
    artworkMissing: "Missing",
    tagsComplete: "Complete",
    labelStatus: "Status",
    labelCutoff: "Cutoff",
    labelPeak: "Peak",
    labelClipping: "Clipping",
    clippedSamplesCount: (n) => `${n.toLocaleString("en-US")} clipped`,
    clippingLabels: {
      Clean: "Clean",
      Safe: "Safe Clipping",
      Normal: "Normal Clipping",
      Heavy: "Heavy (Not Recommended)",
    },
    labelArtist: "Artist",
    labelTitle: "Title",
    labelBpmKey: "BPM / Key",
    labelArtwork: "Artwork",
    labelBitrate: "Bitrate",
    labelSampleRate: "Sample Rate",
    labelDuration: "Duration",
    labelSize: "Size",
    labelMissingTags: "Missing Tags",
    labelDuplicateGroup: "Duplicate Group",
    labelLocation: "Location",
    spectrumTitle: "Spectrum Profile (relative dB)",
    spectrumUnavailable: "Spectrum profile unavailable for this file.",
    dupEmptyTitle: "No duplicates found",
    dupEmptyDesc:
      "All scanned files have unique BLAKE3 hashes and no matching names/tags within duration tolerance.",
    dupExact: "Exact (BLAKE3)",
    dupProbable: "Probable",
    dupGroup: (id) => `Group ${id}`,
    specEmptyTitle: "Inspect a single audio file",
    specEmptyDesc:
      "Select or drag and drop an audio file to inspect its full 2D time-frequency spectrogram, cutoff shelf, and technical details.",
    specLoading: "Generating spectrogram...",
    specLoadingSub: (f) => `Decoding and computing FFT for ${f}`,
    specPaletteLabel: "Palette",
    specPaletteClassic: "Spek Classic",
    specPaletteInferno: "Inferno",
    specPaletteGray: "Grayscale",
    specShowCutoff: "Cutoff Line",
    specChannelsMono: "Mono",
    specChannelsStereo: "Stereo",
    specChannelsN: (n) => `${n} ch`,
    specHoverHint: "Hover over the spectrogram to read time, frequency, and level.",
    specTime: "Time",
    specFreq: "Freq",
    specLevel: "Level",
    statusLabels: {
      TrueLossless: "True Lossless",
      SuspectedUpscale: "Suspected Upscale",
      LossyOk: "Lossy OK",
      LowQualityLossy: "Low Quality Lossy",
      Unreadable: "Unreadable",
    },
  },
  id: {
    appSubtitle: "Offline, read-only, tanpa FFmpeg",
    modeAuditor: "Crate Auditor",
    modeSpectrogram: "Spektrogram",
    cutoffLabel: "Cutoff (Hz)",
    threadsLabel: "Thread",
    threadsAuto: "Auto",
    selectFolder: "Pilih Folder",
    selectAudioFile: "Pilih File Audio",
    rescan: "Scan Ulang",
    exportCsv: "Ekspor CSV",
    exportJson: "Ekspor JSON",
    darkMode: "Gelap",
    lightMode: "Terang",
    darkModeAria: "Aktifkan mode gelap",
    lightModeAria: "Aktifkan mode terang",
    langToggleAria: "Ganti bahasa ke Inggris",
    close: "Tutup",
    exportSaved: (p) => `Laporan berhasil disimpan ke: ${p}`,
    scanningTitle: "Memindai file audio...",
    countingFiles: "Menghitung file...",
    emptyAuditorTitle: "Pilih folder crate untuk mulai audit",
    emptyAuditorDesc:
      "Tarik dan lepas folder musik ke jendela ini, atau klik tombol di bawah. Aplikasi hanya membaca file secara lokal tanpa mengubah atau menghapus file asli.",
    emptyAuditorBtn: "Pilih Folder Crate",
    supportedFormats: "Format didukung: .flac .wav .aiff .aif .mp3 .m4a",
    emptyFolderTitle: "Tidak ditemukan file audio yang didukung",
    emptyFolderDesc: (p) =>
      `Folder ${p} tidak berisi file .flac, .wav, .aiff, .aif, .mp3, atau .m4a.`,
    chooseAnotherFolder: "Pilih Folder Lain",
    dragOverlayFolder: "Lepaskan folder untuk mulai memindai crate",
    dragOverlayEither: "Lepaskan folder untuk audit atau file audio untuk spektrogram",
    dragOverlayFile: "Lepaskan file audio untuk membuka spektrogram",
    summaryTotal: "Total File",
    summaryTrueLossless: "True Lossless",
    summarySuspectedUpscale: "Suspected Upscale",
    summaryLowLossy: "Low Quality Lossy",
    summaryUnreadable: "Unreadable",
    summaryMissingTags: "Tag Kosong",
    summaryDuplicates: "Grup Duplikat",
    summaryElapsed: "Waktu Pindai",
    tabTracks: (n) => `Daftar Track (${n})`,
    tabDuplicates: (n) => `Grup Duplikat (${n})`,
    searchPlaceholder: "Cari nama file, artist, title, atau tag kosong...",
    searchAria: "Cari track",
    filterAll: "Semua",
    filterIssues: "Bermasalah",
    filterTrueLossless: "True Lossless",
    filterUpscale: "Upscale",
    filterLowLossy: "Lossy Rendah",
    filterLossyOk: "Lossy OK",
    filterUnreadable: "Unreadable",
    filterMissingTags: "Tag Kosong",
    colFile: "File",
    colStatus: "Status",
    colCutoff: "Cutoff",
    colFormat: "Format",
    colDuration: "Durasi",
    colMissingTags: "Tag Kosong",
    noFilterMatch: "Tidak ada track yang cocok dengan filter saat ini.",
    resetFilter: "Reset Filter",
    revealExplorer: "Buka di Explorer",
    copyPath: "Salin Path",
    copied: "Tersalin",
    copyFailed: "Gagal menyalin path ke clipboard.",
    openInSpectrogram: "Buka di Spektrogram",
    detailAria: "Detail track",
    closeDetailAria: "Tutup panel detail",
    artworkPresent: "Ada",
    artworkMissing: "Tidak ada",
    tagsComplete: "Lengkap",
    labelStatus: "Status",
    labelCutoff: "Cutoff",
    labelPeak: "Peak",
    labelClipping: "Clipping",
    clippedSamplesCount: (n) => `${n.toLocaleString("id-ID")} klip`,
    clippingLabels: {
      Clean: "Aman",
      Safe: "Clipping Aman",
      Normal: "Clipping Normal",
      Heavy: "Berat (Tidak Direkomendasikan)",
    },
    labelArtist: "Artist",
    labelTitle: "Title",
    labelBpmKey: "BPM / Key",
    labelArtwork: "Artwork",
    labelBitrate: "Bitrate",
    labelSampleRate: "Sample Rate",
    labelDuration: "Durasi",
    labelSize: "Ukuran",
    labelMissingTags: "Tag Kosong",
    labelDuplicateGroup: "Grup Duplikat",
    labelLocation: "Lokasi",
    spectrumTitle: "Kurva Spektrum (dB relatif)",
    spectrumUnavailable: "Grafik spektrum tidak tersedia untuk file ini.",
    dupEmptyTitle: "Tidak ada duplikat ditemukan",
    dupEmptyDesc:
      "Semua file yang dipindai memiliki hash BLAKE3 unik dan tidak ada kecocokan nama/tag dengan durasi berdekatan.",
    dupExact: "Exact (BLAKE3)",
    dupProbable: "Probable",
    dupGroup: (id) => `Grup ${id}`,
    specEmptyTitle: "Periksa 1 file audio secara detail",
    specEmptyDesc:
      "Pilih atau tarik dan lepas 1 file audio untuk melihat spektrogram waktu-frekuensi 2D lengkap, batas cutoff, dan info teknis.",
    specLoading: "Membuat spektrogram...",
    specLoadingSub: (f) => `Mendekode dan menghitung FFT untuk ${f}`,
    specPaletteLabel: "Palet",
    specPaletteClassic: "Spek Classic",
    specPaletteInferno: "Inferno",
    specPaletteGray: "Grayscale",
    specShowCutoff: "Garis Cutoff",
    specChannelsMono: "Mono",
    specChannelsStereo: "Stereo",
    specChannelsN: (n) => `${n} ch`,
    specHoverHint: "Arahkan kursor ke spektrogram untuk membaca waktu, frekuensi, dan level.",
    specTime: "Waktu",
    specFreq: "Frek",
    specLevel: "Level",
    statusLabels: {
      TrueLossless: "True Lossless",
      SuspectedUpscale: "Suspected Upscale",
      LossyOk: "Lossy OK",
      LowQualityLossy: "Low Quality Lossy",
      Unreadable: "Unreadable",
    },
  },
};
