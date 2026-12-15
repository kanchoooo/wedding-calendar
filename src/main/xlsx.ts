import { app, BrowserWindow } from 'electron'
import { openDialog, saveDialog } from './dialogs'
import { join } from 'path'
import ExcelJS from 'exceljs'

/** 엑셀 내보내기·가져오기 (가계부·하객·체크리스트). 화면은 표(행 배열)만 주고받는다 */
export type Cell = string | number | boolean | null
export interface Sheet {
  name: string
  rows: Cell[][]
  widths?: number[]
  /** 이 열들은 금액(#,##0) */
  money?: number[]
}

export async function exportXlsx(win: BrowserWindow | null, defaultName: string, sheets: Sheet[]): Promise<string | null> {
  const r = await saveDialog(win!, { defaultPath: join(app.getPath('downloads'), defaultName), filters: [{ name: '엑셀', extensions: ['xlsx'] }] })
  if (r.canceled || !r.filePath) return null
  const wb = new ExcelJS.Workbook()
  wb.creator = '웨딩캘린더'
  for (const s of sheets.slice(0, 20)) {
    const ws = wb.addWorksheet(String(s.name).slice(0, 31) || '시트')
    for (const row of s.rows.slice(0, 20000)) ws.addRow(row.map((c) => (typeof c === 'string' ? c.slice(0, 5000) : c)))
    const head = ws.getRow(1)
    head.font = { bold: true }
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF6E6E8' } }
    ws.views = [{ state: 'frozen', ySplit: 1 }]
    ;(s.widths ?? []).forEach((w, i) => (ws.getColumn(i + 1).width = w))
    for (const c of s.money ?? []) ws.getColumn(c + 1).numFmt = '#,##0'
  }
  await wb.xlsx.writeFile(r.filePath)
  return r.filePath
}

/** 고른 엑셀의 시트들을 글자·숫자 표로 */
export async function importXlsx(win: BrowserWindow | null): Promise<{ name: string; rows: Cell[][] }[] | null> {
  const r = await openDialog(win!, { title: '엑셀 파일 고르기', properties: ['openFile'], filters: [{ name: '엑셀', extensions: ['xlsx'] }] })
  if (r.canceled || !r.filePaths[0]) return null
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(r.filePaths[0])
  const out: { name: string; rows: Cell[][] }[] = []
  wb.eachSheet((ws) => {
    const rows: Cell[][] = []
    ws.eachRow({ includeEmpty: false }, (row) => {
      const vals: Cell[] = []
      row.eachCell({ includeEmpty: true }, (cell, col) => {
        let v: unknown = cell.value
        if (v && typeof v === 'object') {
          const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[] }
          if (v instanceof Date) v = `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
          else if (o.result !== undefined) v = o.result
          else if (o.richText) v = o.richText.map((t) => t.text).join('')
          else if (o.text !== undefined) v = o.text
          else v = String(v)
        }
        vals[col - 1] = typeof v === 'number' || typeof v === 'boolean' ? v : v === null || v === undefined ? null : String(v)
      })
      rows.push(Array.from(vals, (x) => x ?? null))
      if (rows.length > 20000) return
    })
    out.push({ name: ws.name, rows })
  })
  return out
}
