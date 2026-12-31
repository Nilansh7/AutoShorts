async function listVideos(drive, folderId) {
  const folder = await drive.files.get({ fileId: folderId, fields: 'name', supportsAllDrives: true });
  const files = [];
  let pageToken;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and mimeType contains 'video/' and trashed = false`,
      fields: 'nextPageToken, files(id,name,description,md5Checksum,videoMediaMetadata)',
      orderBy: 'createdTime',
      pageSize: 1000,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    files.push(...res.data.files);
    pageToken = res.data.nextPageToken;
  } while (pageToken);
  return files.map((f) => ({ ...f, genre: folder.data.name }));
}

module.exports = { listVideos };
