import { strToU8, zipSync } from 'fflate';
import type { CompletedSubjectAverage } from '../utils/curriculumUtils';
import type { SubjectWithStatus } from '../interfaces/Subject';
import { roundPartialAverage } from '../utils/academicUtils';

type CellValue = string | number | null;

interface CellDefinition {
  value: CellValue;
  style: number;
}

const yearTitles = [
  'PRIMER AÑO (CBC, cuatrimestre no especificado)',
  'SEGUNDO AÑO',
  'TERCER AÑO',
  'CUARTO AÑO',
  'QUINTO AÑO',
  'SEXTO AÑO',
];

function getYear(subject: SubjectWithStatus): number {
  return subject.semester === 0 ? 1 : Math.ceil(subject.semester / 2);
}

function getPartialResults(subject: SubjectWithStatus): string | null {
  const grades = subject.academicRecord?.partialGrades
    .map((partial) => partial.value)
    .filter((grade): grade is number => grade !== null);
  return grades?.length ? grades.join(' | ') : null;
}

function getDefinitiveGrade(subject: SubjectWithStatus): number | null {
  const record = subject.academicRecord;
  if (subject.status !== 'approved' || !record) return null;

  if (record.passedByPromotion === true) {
    const firstGrade = record.partialGrades[0]?.value;
    const secondGrade = record.partialGrades[1]?.value;
    if (firstGrade === null || firstGrade === undefined || secondGrade === null || secondGrade === undefined) {
      return null;
    }
    return roundPartialAverage((firstGrade + secondGrade) / 2);
  }

  if (record.passedByPromotion === false) return record.finalGrade;
  return null;
}

function columnName(column: number): string {
  let name = '';
  let current = column;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    current = Math.floor((current - 1) / 26);
  }
  return name;
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (character) => {
    switch (character) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case '"':
        return '&quot;';
      default:
        return '&apos;';
    }
  });
}

function cellXml(row: number, column: number, cell: CellDefinition): string {
  const reference = `${columnName(column)}${row}`;
  if (cell.value === null) return `<c r="${reference}" s="${cell.style}"/>`;
  if (typeof cell.value === 'number') {
    return `<c r="${reference}" s="${cell.style}"><v>${cell.value}</v></c>`;
  }
  return `<c r="${reference}" s="${cell.style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
    cell.value
  )}</t></is></c>`;
}

function setCell(
  rows: Map<number, Map<number, CellDefinition>>,
  row: number,
  column: number,
  value: CellValue,
  style: number
): void {
  const cells = rows.get(row) ?? new Map<number, CellDefinition>();
  cells.set(column, { value, style });
  rows.set(row, cells);
}

function setMergedCells(
  rows: Map<number, Map<number, CellDefinition>>,
  mergedRanges: string[],
  row: number,
  startColumn: number,
  endColumn: number,
  value: CellValue,
  style: number
): void {
  for (let column = startColumn; column <= endColumn; column += 1) {
    setCell(rows, row, column, column === startColumn ? value : null, style);
  }
  mergedRanges.push(`${columnName(startColumn)}${row}:${columnName(endColumn)}${row}`);
}

function writeYearBlock(
  rows: Map<number, Map<number, CellDefinition>>,
  mergedRanges: string[],
  row: number,
  startColumn: number,
  year: number,
  subjects: SubjectWithStatus[]
): void {
  setMergedCells(rows, mergedRanges, row, startColumn, startColumn + 4, yearTitles[year - 1], 4);

  const headers = ['Materia', 'Primer cuatrimestre', 'Segundo cuatrimestre', 'Final', 'Nota definitiva'];
  headers.forEach((header, index) => {
    setCell(rows, row + 1, startColumn + index, header, index === 4 ? 6 : 5);
  });

  subjects.forEach((subject, index) => {
    const subjectRow = row + 2 + index;
    const firstQuarter = subject.semester === 0 || subject.semester % 2 === 1;
    const partialResults = getPartialResults(subject);

    setCell(rows, subjectRow, startColumn, subject.name, 1);
    setCell(rows, subjectRow, startColumn + 1, firstQuarter ? partialResults : null, 1);
    setCell(rows, subjectRow, startColumn + 2, firstQuarter ? null : partialResults, 1);
    setCell(rows, subjectRow, startColumn + 3, subject.academicRecord?.finalGrade ?? null, 2);
    setCell(rows, subjectRow, startColumn + 4, getDefinitiveGrade(subject), 3);
  });
}

function writeAverage(
  rows: Map<number, Map<number, CellDefinition>>,
  mergedRanges: string[],
  row: number,
  startColumn: number,
  label: string,
  average: CompletedSubjectAverage
): void {
  setMergedCells(rows, mergedRanges, row, startColumn, startColumn + 2, label, 7);
  setMergedCells(rows, mergedRanges, row, startColumn + 3, startColumn + 4, average.average, 8);
}

function createStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="0.00"/></numFmts>
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFED4DED"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF000000"/></left>
      <right style="thin"><color rgb="FF000000"/></right>
      <top style="thin"><color rgb="FF000000"/></top>
      <bottom style="thin"><color rgb="FF000000"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="9">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function createWorksheetXml(
  rows: Map<number, Map<number, CellDefinition>>,
  mergedRanges: string[],
  lastRow: number
): string {
  const rowXml = Array.from(rows.entries())
    .sort(([firstRow], [secondRow]) => firstRow - secondRow)
    .map(([row, cells]) => {
      const cellsXml = Array.from(cells.entries())
        .sort(([firstColumn], [secondColumn]) => firstColumn - secondColumn)
        .map(([column, cell]) => cellXml(row, column, cell))
        .join('');
      return `<row r="${row}">${cellsXml}</row>`;
    })
    .join('');

  const columns = [
    36, 20, 20, 12, 17, 3, 36, 20, 20, 12, 17,
  ].map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('');
  const merges = mergedRanges.length
    ? `<mergeCells count="${mergedRanges.length}">${mergedRanges.map((range) => `<mergeCell ref="${range}"/>`).join('')}</mergeCells>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:K${lastRow}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A3" sqref="A3"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${columns}</cols>
  <sheetData>${rowXml}</sheetData>
  ${merges}
  <pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

export async function exportCurriculumToExcel(
  subjects: SubjectWithStatus[],
  cbcAverage: CompletedSubjectAverage,
  careerAverage: CompletedSubjectAverage
): Promise<void> {
  const rows = new Map<number, Map<number, CellDefinition>>();
  const mergedRanges: string[] = [];
  const subjectsByYear = Array.from({ length: yearTitles.length }, (_, index) =>
    subjects
      .filter((subject) => getYear(subject) === index + 1)
      .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code))
  );

  let row = 1;
  for (let yearIndex = 0; yearIndex < subjectsByYear.length; yearIndex += 2) {
    const leftSubjects = subjectsByYear[yearIndex];
    const rightSubjects = subjectsByYear[yearIndex + 1] ?? [];
    writeYearBlock(rows, mergedRanges, row, 1, yearIndex + 1, leftSubjects);
    writeYearBlock(rows, mergedRanges, row, 7, yearIndex + 2, rightSubjects);
    row += Math.max(leftSubjects.length, rightSubjects.length) + 4;
  }

  writeAverage(rows, mergedRanges, row, 1, 'Promedio CBC', cbcAverage);
  writeAverage(rows, mergedRanges, row, 7, 'Promedio carrera', careerAverage);

  const lastRow = row;
  const files = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="Materias" sheetId="1" r:id="rId1"/></sheets>
</workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(createWorksheetXml(rows, mergedRanges, lastRow)),
    'xl/styles.xml': strToU8(createStylesXml()),
  };
  const workbookBytes = zipSync(files, { level: 6 });
  const blob = new Blob([workbookBytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'bioingenieria-materias.xlsx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
