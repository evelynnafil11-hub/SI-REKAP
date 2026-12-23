// Ganti dengan ID Folder Induk Google Drive kamu (contoh: PROJECT REKAPAN PETUGAS)
const PARENT_FOLDER_ID = "1gIt1Suh_QBwrV14n2x_VZh7oM1mxC8Zn";
const MONTH_NAMES = [
  "JANUARI", "FEBRUARI", "MARET", "APRIL", "MEI", "JUNI",
  "JULI", "AGUSTUS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DESEMBER",
];

function getDateKey(value, timezone) {
  if (value instanceof Date && !isNaN(value.getTime())) {   
    return Utilities.formatDate(value, timezone, "yyyy-MM-dd");
  }

  if (typeof value === "string") {
    const match = value.match(/(\d{1,2})\s*-\s*(\d{1,2})\s*-\s*(\d{4})/);
    if (match) {
      const day = match[1].padStart(2, "0");
      const month = match[2].padStart(2, "0");
      return `${match[3]}-${month}-${day}`;
    }
  }

  return "";
}

function getMonthlySheet(spreadsheet, date, timezone) {
  const monthIndex = Number(Utilities.formatDate(date, timezone, "M")) - 1;
  const year = Utilities.formatDate(date, timezone, "yyyy");
  const sheetName = `${MONTH_NAMES[monthIndex]} ${year}`;
  let sheet = spreadsheet.getSheetByName(sheetName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    sheet.appendRow(["NO", "NAMA", "JUMLAH UPLOAD", "WAKTU UPLOAD"]);
    sheet.setFrozenRows(1);
  }

  return sheet;
}

// Rekap per petugas ditaruh di tab bulanan yang sama, di samping tabel harian (mulai kolom G).
function getMonthlyRecapStartColumn() {
  return 7; // Kolom G (beri jarak 2 kolom dari tabel harian A-D)
}

function getDateSortKey(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  if (typeof value === "string") {
    const match = value.match(/(\d{1,2})\s*-\s*(\d{1,2})\s*-\s*(\d{4})/);
    if (match) {
      const day = match[1].padStart(2, "0");
      const month = match[2].padStart(2, "0");
      return `${match[3]}-${month}-${day}`;
    }

    const parsed = Date.parse(value);
    if (!isNaN(parsed)) {
      const date = new Date(parsed);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }

  return "";
}

function sortMonthlySheetByDate(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 3) {
    return;
  }

  const dataRange = sheet.getRange(2, 1, lastRow - 1, 4);
  const rows = dataRange.getValues();

  rows.sort((a, b) => {
    const keyA = getDateSortKey(a[3]) || "9999-99-99";
    const keyB = getDateSortKey(b[3]) || "9999-99-99";
    if (keyA !== keyB) {
      return keyA < keyB ? -1 : 1;
    }
    return String(a[1]).localeCompare(String(b[1]), "id-ID");
  });

  rows.forEach((row, index) => {
    row[0] = index + 1;
  });

  dataRange.setValues(rows);
}

function refreshMonthlyRecap(spreadsheet, date, timezone) {
  const monthlySheet = getMonthlySheet(spreadsheet, date, timezone);
  const lastRow = monthlySheet.getLastRow();

  const recapMap = new Map();

  if (lastRow >= 2) {
    const rows = monthlySheet.getRange(2, 1, lastRow - 1, 4).getValues();
    rows.forEach((row) => {
      const name = String(row[1]).trim().toUpperCase();
      if (!name) return;

      const uploadCount = Number(row[2]) || 0;
      const current = recapMap.get(name) || { name, total: 0 };
      current.total += uploadCount;
      recapMap.set(name, current);
    });
  }

  const recapRows = Array.from(recapMap.values())
    .sort((a, b) => {
      // Urut nama A-Z agar mudah dicocokkan (ubah ke b.total-a.total jika ingin urut terbanyak)
      return a.name.localeCompare(b.name, "id-ID");
    })
    .map((item, index) => [
      index + 1,
      item.name,
      item.total,
    ]);

  const startCol = getMonthlyRecapStartColumn(); // G, H, I
  const numCols = 3;
  const maxRows = Math.max(monthlySheet.getLastRow(), 2);

  // Bersihkan area rekap lama di tab bulanan yang sama (samping tabel harian)
  monthlySheet.getRange(1, startCol, maxRows, numCols).clearContent().clearFormat();

  // Header rekap
  monthlySheet.getRange(1, startCol, 1, numCols)
    .setValues([["NO", "NAMA", "JUMLAH"]])
    .setFontWeight("bold")
    .setBackground("#f3f4f6");

  if (recapRows.length > 0) {
    monthlySheet.getRange(2, startCol, recapRows.length, numCols).setValues(recapRows);
    monthlySheet.getRange(2, startCol, recapRows.length, 1).setNumberFormat("0");
    monthlySheet.getRange(2, startCol + 2, recapRows.length, 1).setNumberFormat("0");
  }

  // Baris TOTAL di bawah (seperti contoh)
  const totalRowIndex = 2 + recapRows.length;
  const totalUploads = recapRows.reduce((sum, row) => sum + (Number(row[2]) || 0), 0);
  monthlySheet.getRange(totalRowIndex, startCol, 1, numCols)
    .setValues([["TOTAL", `${recapRows.length} Petugas`, totalUploads]])
    .setFontWeight("bold")
    .setBackground("#f9fafb");
  monthlySheet.getRange(totalRowIndex, startCol + 2, 1, 1).setNumberFormat("0");

  // Rapikan lebar kolom rekap
  monthlySheet.setColumnWidth(startCol, 50);       // NO
  monthlySheet.setColumnWidth(startCol + 1, 220);   // NAMA
  monthlySheet.setColumnWidth(startCol + 2, 90);    // JUMLAH

  // Border agar terlihat seperti "kotak" di samping
  const boxRows = recapRows.length + 2; // header + data + total (minimal 2 baris)
  monthlySheet.getRange(1, startCol, boxRows, numCols).setBorder(
    true, true, true, true, true, true,
    "#999999",
    SpreadsheetApp.BorderStyle.SOLID
  );
}

function urutkanSemuaTabBulan() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const pattern = new RegExp("^(" + MONTH_NAMES.join("|") + ")\\s+\\d{4}$");
  spreadsheet.getSheets().forEach((sheet) => {
    if (pattern.test(sheet.getName())) {
      sortMonthlySheetByDate(sheet);
    }
  });
}

function refreshSemuaRekapBulanan() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const timezone = spreadsheet.getSpreadsheetTimeZone();
  const pattern = new RegExp("^(" + MONTH_NAMES.join("|") + ")\\s+(\\d{4})$");
  spreadsheet.getSheets().forEach((sheet) => {
    const match = sheet.getName().match(pattern);
    if (match) {
      const monthIndex = MONTH_NAMES.indexOf(match[1]);
      const year = Number(match[2]);
      const date = new Date(year, monthIndex, 1);
      sortMonthlySheetByDate(sheet);
      refreshMonthlyRecap(spreadsheet, date, timezone);
    }
  });
}

function getOrCreateFolder(parentFolder, folderName) {
  const folders = parentFolder.getFoldersByName(folderName);
  return folders.hasNext() ? folders.next() : parentFolder.createFolder(folderName);
}

function getDailyStaffFolder(parentFolder, date, timezone, staffName) {
  const year = Utilities.formatDate(date, timezone, "yyyy");
  const monthIndex = Number(Utilities.formatDate(date, timezone, "M")) - 1;
  const dateName = Utilities.formatDate(date, timezone, "dd-MM-yyyy");
  const yearFolder = getOrCreateFolder(parentFolder, year);
  const monthFolder = getOrCreateFolder(yearFolder, MONTH_NAMES[monthIndex]);
  const dateFolder = getOrCreateFolder(monthFolder, dateName);
  return getOrCreateFolder(dateFolder, staffName);
}

function migrateLegacyFolderContents(folder, parentFolder, timezone, staffName) {
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    const destination = getDailyStaffFolder(
      parentFolder,
      file.getDateCreated(),
      timezone,
      staffName
    );
    file.moveTo(destination);
  }

  const subfolders = folder.getFolders();
  while (subfolders.hasNext()) {
    const subfolder = subfolders.next();
    migrateLegacyFolderContents(subfolder, parentFolder, timezone, staffName);
    if (!subfolder.getFiles().hasNext() && !subfolder.getFolders().hasNext()) {
      subfolder.setTrashed(true);
    }
  }
}

function migrateLegacyStaffFolder(parentFolder, staffName, timezone) {
  const folders = parentFolder.getFolders();
  while (folders.hasNext()) {
    const legacyFolder = folders.next();
    if (legacyFolder.getName().trim().toUpperCase() !== staffName) {
      continue;
    }

    migrateLegacyFolderContents(legacyFolder, parentFolder, timezone, staffName);

    if (!legacyFolder.getFiles().hasNext() && !legacyFolder.getFolders().hasNext()) {
      legacyFolder.setTrashed(true);
    }
  }
}

function configureQueueCheckboxes(queueSheet) {
  const lastRow = queueSheet.getLastRow();
  queueSheet.getRange(1, 11).setValue("STATUS");
  if (lastRow < 2) {
    return;
  }

  const statusRange = queueSheet.getRange(2, 11, lastRow - 1, 1);
  const statuses = statusRange.getValues().map(([value]) => {
    if (typeof value === "boolean") {
      return [value];
    }

    const status = String(value).trim().toUpperCase();
    return [status === "SELESAI" || status === "SUDAH DIISI" || status === "TRUE"];
  });

  statusRange.setDataValidation(
    SpreadsheetApp.newDataValidation().requireCheckbox().build()
  );
  statusRange.setValues(statuses);
}

function convertQueueStatusToCheckboxes() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const queueSheet = spreadsheet.getSheetByName("ANTREAN GOOGLE FORM");
  if (!queueSheet) {
    throw new Error('Sheet "ANTREAN GOOGLE FORM" tidak ditemukan.');
  }

  configureQueueCheckboxes(queueSheet);
}

function ensureQueueSheet(spreadsheet) {
  const queueSheetName = "ANTREAN GOOGLE FORM";
  let queueSheet = spreadsheet.getSheetByName(queueSheetName);
  if (!queueSheet) {
    queueSheet = spreadsheet.insertSheet(queueSheetName);
  }

  if (queueSheet.getLastRow() === 0) {
    queueSheet.appendRow([
      "WAKTU MASUK",
      "NAMA PETUGAS",
      "UNIT",
      "USERNAME",
      "RATING",
      "TANGGAL ULASAN",
      "JAM ULASAN",
      "ULASAN",
      "FOTO DI DRIVE",
      "GOOGLE FORM",
      "STATUS",
    ]);
    queueSheet.setFrozenRows(1);
  }

  return queueSheet;
}

function appendQueueRow(queueSheet, now, namaPetugas, eviden, savedFile) {
  const e = eviden || {};
  const queueRow = queueSheet.getLastRow() + 1;
  const hasForm = Boolean(e.formUrl);

  queueSheet.getRange(queueRow, 1, 1, 11).setValues([[
    now,
    namaPetugas,
    e.unit || "",
    e.username || "",
    e.rating || "",
    e.reviewDate || "",
    e.reviewTime || "",
    e.reviewText || "",
    "Buka foto",
    hasForm ? "Buka Form" : "-",
    false,
  ]]);
  queueSheet.getRange(queueRow, 1).setNumberFormat("dd-MM-yyyy HH:mm");
  queueSheet.getRange(queueRow, 11).insertCheckboxes();
  queueSheet.getRange(queueRow, 9).setRichTextValue(
    SpreadsheetApp.newRichTextValue()
      .setText("Buka foto")
      .setLinkUrl(savedFile.getUrl())
      .build()
  );

  if (hasForm) {
    queueSheet.getRange(queueRow, 10).setRichTextValue(
      SpreadsheetApp.newRichTextValue()
        .setText("Buka Form")
        .setLinkUrl(e.formUrl)
        .build()
    );
  }

  return queueRow;
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const namaPetugas = data.nama;
    const filename = data.filename;
    const filedata = data.filedata;

    const now = new Date();
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const timezone = spreadsheet.getSpreadsheetTimeZone();
    const todayKey = getDateKey(now, timezone);
    const parentFolder = DriveApp.getFolderById(PARENT_FOLDER_ID);
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);

    let dailyCount = 0;
    try {
      const normalizedName = namaPetugas.trim().toUpperCase();
      migrateLegacyStaffFolder(parentFolder, normalizedName, timezone);
      const targetFolder = getDailyStaffFolder(
        parentFolder,
        now,
        timezone,
        normalizedName
      );

      const splitData = filedata.split(',');
      const contentType = splitData[0].match(/:(.*?);/)[1];
      const decodedBytes = Utilities.base64Decode(splitData[1]);
      const blob = Utilities.newBlob(decodedBytes, contentType, filename);
      const savedFile = targetFolder.createFile(blob);

      const files = targetFolder.getFiles();
      while (files.hasNext()) {
        const file = files.next();
        if (getDateKey(file.getDateCreated(), timezone) === todayKey) {
          dailyCount++;
        }
      }

      try {
        const queueSheet = ensureQueueSheet(spreadsheet);
        appendQueueRow(queueSheet, now, normalizedName, data.eviden, savedFile);
        configureQueueCheckboxes(queueSheet);
      } catch (queueError) {
        Logger.log("Gagal menulis antrean Google Form: " + queueError);
      }

      try {
        const sheet = getMonthlySheet(spreadsheet, now, timezone);
        const rows = sheet.getDataRange().getValues();
        let matchingRow = 0;

        for (let i = 1; i < rows.length; i++) {
          const sameName =
            String(rows[i][1]).trim().toUpperCase() === normalizedName;
          const sameDate = getDateKey(rows[i][3], timezone) === todayKey;
          if (sameName && sameDate) {
            matchingRow = i + 1;
          }
        }

        const targetRow = matchingRow || sheet.getLastRow() + 1;
        if (!matchingRow) {
          sheet.getRange(targetRow, 1).setValue(sheet.getLastRow());
          sheet.getRange(targetRow, 2).setValue(normalizedName);
        }
        sheet.getRange(targetRow, 3).setValue(dailyCount);
        sheet.getRange(targetRow, 4).setValue(now).setNumberFormat("dddd, dd-MM-yyyy HH:mm");
        sortMonthlySheetByDate(sheet);
        refreshMonthlyRecap(spreadsheet, now, timezone);
      } catch (recapError) {
        Logger.log("Gagal memperbarui rekap bulanan: " + recapError);
      }
    } finally {
      lock.releaseLock();
    }

    return ContentService.createTextOutput(JSON.stringify({ status: "success", totalHarian: dailyCount, tanggal: todayKey }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: error.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
