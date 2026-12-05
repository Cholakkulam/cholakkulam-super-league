/* Admin-only backup shortcuts. Google account permissions remain required. */
(() => {
    moduleHandlers.backup = async () => {
        requireAdmin();
        const links = [
            ['folder-open', 'Open Google Drive', 'https://drive.google.com/drive/folders/1UkH0D9VoqJOI_5MXUjlM1EJnTH6F4xMG', 'View saved backup copies and media folders.'],
            ['file-spreadsheet', 'Master Backup & History', 'https://docs.google.com/spreadsheets/d/1LIdQRxAdGQV4XM1LodMMgAxw77iJZKMrwqpyOOirG14/edit', 'Open the master spreadsheet and Backup Log.'],
            ['cloud-upload', 'Run Backup in Apps Script', 'https://script.google.com/u/0/home/projects/1bDk_ZIF147n9aXw1rpuhzN86sMa8yeaSmVo9bi6l_BGvJld32Y6hx7Li/edit', 'Select dailyCSLBackup and click Run.']
        ];
        $('moduleContent').innerHTML = `<div class="content-card"><h3>Database & Media Backup</h3><p>All seasons. Check the Backup Log for the latest result. Google account access is required.</p>${links.map(([i,t,u,d])=>`<div style="margin:16px 0"><a class="secondary-button" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${icon(i)} ${esc(t)}</a><p>${esc(d)}</p></div>`).join('')}<h3>Excel Backup</h3><p>Open Google Drive and download a dated CSL_EXCEL_BACKUP file.</p><h3>Restore Database</h3><p>Not enabled. A tested restore procedure is required before modifying live data.</p></div>`;
        refreshIcons();
    };
})();
