import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { resolveAddonPackage } from '../addonRoot';
import { upsertTableName } from '../codegen/manifestEdit';
import {
  buildAddonTableName,
  isSafeSqlIdent,
  isValidAddonTableName,
} from '../naming';

const DATA_TYPES = [
  'int',
  'varchar(50)',
  'varchar(100)',
  'varchar(255)',
  'text',
  'timestamp',
  'bit',
  'decimal(18,2)',
];

type TableField = {
  FieldName: string;
  DataType: string;
  NotNullable?: boolean;
  AutoIncrement?: boolean;
  DefaultValue?: string;
  Comment?: string;
};

type TableJson = {
  TableName: string;
  PrimaryKeyFields: string;
  Fields: TableField[];
};

function tablesDir(root: string): string {
  return path.join(root, 'tables');
}

function listTableFiles(root: string): string[] {
  const dir = tablesDir(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => path.join(dir, f));
}

function writeTable(filePath: string, table: TableJson): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(table, null, 2) + '\n');
}

async function createTable(uri?: vscode.Uri): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;

  const suffix = await vscode.window.showInputBox({
    prompt: 'Table suffix (PascalCase fragment, e.g. Notes)',
    value: 'Notes',
    validateInput: (v) => {
      const name = buildAddonTableName(pkg.manifest.id, v);
      if (!isValidAddonTableName(name, pkg.manifest.id)) {
        return 'Invalid table name for this addon id';
      }
      return null;
    },
  });
  if (!suffix) return;

  const tableName = buildAddonTableName(pkg.manifest.id, suffix);
  const filePath = path.join(tablesDir(pkg.root), `${tableName}.json`);
  if (fs.existsSync(filePath)) {
    vscode.window.showErrorMessage(`Table file already exists: ${tableName}.json`);
    return;
  }

  const starter = await vscode.window.showQuickPick(
    [
      { label: 'Id only', description: 'Primary key only' },
      { label: 'Id + Note + CreatedAt', description: 'Simple notes shape' },
      { label: 'Id + Name + CreatedAt', description: 'Named entity' },
    ],
    { placeHolder: 'Starter fields' }
  );
  if (!starter) return;

  const fields: TableField[] = [
    {
      FieldName: 'Id',
      DataType: 'int',
      NotNullable: true,
      AutoIncrement: true,
      Comment: 'Primary key',
    },
  ];
  if (starter.label.includes('Note')) {
    fields.push({
      FieldName: 'Note',
      DataType: 'text',
      NotNullable: true,
      Comment: 'Note body',
    });
  }
  if (starter.label.includes('Name')) {
    fields.push({
      FieldName: 'Name',
      DataType: 'varchar(255)',
      NotNullable: true,
      Comment: 'Display name',
    });
  }
  if (starter.label.includes('CreatedAt')) {
    fields.push({
      FieldName: 'CreatedAt',
      DataType: 'timestamp',
      NotNullable: true,
      DefaultValue: 'CURRENT_TIMESTAMP',
    });
  }

  const table: TableJson = {
    TableName: tableName,
    PrimaryKeyFields: 'Id',
    Fields: fields,
  };
  writeTable(filePath, table);
  upsertTableName(pkg, tableName);

  const doc = await vscode.workspace.openTextDocument(filePath);
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(`Created ${tableName}`);
}

async function editTable(uri?: vscode.Uri): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;

  const files = listTableFiles(pkg.root);
  if (!files.length) {
    vscode.window.showErrorMessage('No tables/*.json in this addon. Create one first.');
    return;
  }

  const pick = await vscode.window.showQuickPick(
    files.map((f) => ({ label: path.basename(f, '.json'), description: f, file: f })),
    { placeHolder: 'Table to edit' }
  );
  if (!pick) return;

  let table: TableJson;
  try {
    table = JSON.parse(fs.readFileSync(pick.file, 'utf8')) as TableJson;
  } catch {
    vscode.window.showErrorMessage('Invalid table JSON');
    return;
  }

  const action = await vscode.window.showQuickPick(
    [
      { label: 'Add field' },
      { label: 'Delete field' },
      { label: 'Open file' },
    ],
    { placeHolder: 'Edit action' }
  );
  if (!action) return;
  if (action.label === 'Open file') {
    const doc = await vscode.workspace.openTextDocument(pick.file);
    await vscode.window.showTextDocument(doc);
    return;
  }

  if (action.label === 'Delete field') {
    const removable = table.Fields.filter((f) => f.FieldName !== 'Id');
    if (!removable.length) {
      vscode.window.showErrorMessage('No removable fields (Id is protected).');
      return;
    }
    const del = await vscode.window.showQuickPick(
      removable.map((f) => ({ label: f.FieldName, description: f.DataType })),
      { placeHolder: 'Field to delete' }
    );
    if (!del) return;
    table.Fields = table.Fields.filter((f) => f.FieldName !== del.label);
    writeTable(pick.file, table);
    const doc = await vscode.workspace.openTextDocument(pick.file);
    await vscode.window.showTextDocument(doc);
    vscode.window.showInformationMessage(`Deleted field ${del.label}`);
    return;
  }

  const fieldName = await vscode.window.showInputBox({
    prompt: 'FieldName',
    validateInput: (v) => {
      if (!isSafeSqlIdent(v.trim())) return 'Use A-Z, a-z, 0-9, underscore';
      if (table.Fields.some((f) => f.FieldName === v.trim())) return 'Field already exists';
      return null;
    },
  });
  if (!fieldName) return;

  const typePick = await vscode.window.showQuickPick(
    DATA_TYPES.map((t) => ({ label: t })),
    { placeHolder: 'DataType' }
  );
  if (!typePick) return;

  const nullable = await vscode.window.showQuickPick(
    [
      { label: 'Nullable' },
      { label: 'Not nullable' },
    ],
    { placeHolder: 'Nullability' }
  );
  if (!nullable) return;

  let defaultValue: string | undefined;
  if (typePick.label === 'timestamp') {
    const d = await vscode.window.showQuickPick(
      [
        { label: '(none)' },
        { label: 'CURRENT_TIMESTAMP' },
      ],
      { placeHolder: 'DefaultValue' }
    );
    if (!d) return;
    if (d.label !== '(none)') defaultValue = d.label;
  }

  const field: TableField = {
    FieldName: fieldName.trim(),
    DataType: typePick.label,
    NotNullable: nullable.label === 'Not nullable',
  };
  if (defaultValue) field.DefaultValue = defaultValue;
  table.Fields.push(field);
  writeTable(pick.file, table);
  upsertTableName(pkg, table.TableName);

  const doc = await vscode.workspace.openTextDocument(pick.file);
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(`Added field ${field.FieldName}`);
}

export async function wizardTables(uri?: vscode.Uri): Promise<void> {
  const mode = await vscode.window.showQuickPick(
    [
      { label: 'Create table', description: 'New tables/Addon_*.json' },
      { label: 'Edit table', description: 'Add field or open existing' },
    ],
    { placeHolder: 'Addon table wizard' }
  );
  if (!mode) return;
  if (mode.label.startsWith('Create')) await createTable(uri);
  else await editTable(uri);
}
