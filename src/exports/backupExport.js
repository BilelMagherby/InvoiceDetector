import {
  dbGetAllDocuments,
  dbGetAllFileBlobs,
  dbGetAllProjects,
} from '../db/indexedDb';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function base64DataUrlToBlob(dataUrl, fallbackMime = 'application/octet-stream') {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binary = atob(parts[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function exportFullBackup(settings) {
  const [projects, documents, fileBlobs] = await Promise.all([
    dbGetAllProjects(),
    dbGetAllDocuments(),
    dbGetAllFileBlobs(),
  ]);

  const serializedBlobs = await Promise.all(
    fileBlobs.map(async (b) => ({
      id: b.id,
      fileName: b.fileName,
      mimeType: b.mimeType,
      dataUrl: b.blob ? await blobToBase64(b.blob) : null,
    }))
  );

  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings,
    projects,
    documents,
    fileBlobs: serializedBlobs,
  };

  const jsonBlob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(jsonBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `smart-invoice-auditor-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function parseBackupFile(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.documents)) {
    throw new Error('Invalid backup file structure.');
  }

  const fileBlobs = (parsed.fileBlobs || [])
    .filter((b) => b && b.id && b.dataUrl)
    .map((b) => ({
      id: b.id,
      fileName: b.fileName,
      mimeType: b.mimeType,
      blob: base64DataUrlToBlob(b.dataUrl, b.mimeType),
    }));

  return {
    projects: parsed.projects,
    documents: parsed.documents,
    fileBlobs,
    settings: parsed.settings || null,
  };
}
