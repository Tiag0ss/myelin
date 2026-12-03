#!/usr/bin/env node
/**
 * Anonymize display names / PII in a Myelin database for safe documentation screenshots.
 *
 * Outlook / Graph calendar events are NOT in MySQL — see scripts/docs-obfuscate-outlook-in-page.js
 * and docs/synapse-myelin-manual/media/README.md.
 *
 * Usage:
 *   node scripts/anonymize-demo-data.mjs              # dry-run (default)
 *   node scripts/anonymize-demo-data.mjs --apply      # write changes
 *   node scripts/anonymize-demo-data.mjs --apply --users-only
 *
 * Users: every Username/Email is rewritten. First admin (or username matching
 * become admin2, admin3, …; everyone else user{id}@example.invalid.
 *
 * Reads DB_* from .env (same as the app). Destructive — take a backup first.
 */

import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const args = new Set(process.argv.slice(2));
const APPLY = args.has('--apply');
const USERS_ONLY = args.has('--users-only');

const provider = String(process.env.DB_PROVIDER || 'mysql').toLowerCase();
if (provider !== 'mysql') {
  console.error(`This script currently supports DB_PROVIDER=mysql only (got "${provider}").`);
  process.exit(1);
}

const FIRST_NAMES = [
  'Alex', 'Blake', 'Casey', 'Dana', 'Eden', 'Finn', 'Gray', 'Harper', 'Indigo', 'Jordan',
  'Kai', 'Logan', 'Morgan', 'Noah', 'Oakley', 'Parker', 'Quinn', 'Riley', 'Sage', 'Taylor',
];
const LAST_NAMES = [
  'Adams', 'Baker', 'Carter', 'Dixon', 'Evans', 'Foster', 'Garcia', 'Hayes', 'Ingram', 'Jones',
  'Klein', 'Lewis', 'Moore', 'Nguyen', 'Owen', 'Patel', 'Quinn', 'Reed', 'Singh', 'Turner',
];

function pick(list, id) {
  return list[Math.abs(Number(id) || 0) % list.length];
}

function pad(id, width = 3) {
  return String(id).padStart(width, '0');
}

/** @type {{ label: string, sql: string, params?: any[] }[]} */
const plan = [];

function enqueue(label, sql, params = []) {
  plan.push({ label, sql, params });
}

async function main() {
  const pool = await mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'projectmanagement',
    connectionLimit: 5,
    multipleStatements: false,
  });

  const conn = await pool.getConnection();
  try {
    console.log(`Mode: ${APPLY ? 'APPLY (writes)' : 'DRY-RUN (no writes)'}`);
    console.log(`Database: ${process.env.DB_HOST}/${process.env.DB_NAME}`);
    console.log(`users-only=${USERS_ONLY}`);
    console.log('');

    if (!USERS_ONLY) {
    // --- Organizations ---
    const [orgs] = await conn.execute('SELECT Id FROM Organizations ORDER BY Id');
    for (const row of orgs) {
      const id = row.Id;
      enqueue(
        `Organizations#${id}`,
        `UPDATE Organizations SET Name = ?, Abbreviation = ?, Description = ? WHERE Id = ?`,
        [`Organization ${pad(id)}`, `ORG${pad(id, 2)}`, `Demo organization ${pad(id)}.`, id]
      );
    }

    // --- Customers ---
    const [customers] = await conn.execute('SELECT Id FROM Customers ORDER BY Id');
    for (const row of customers) {
      const id = row.Id;
      enqueue(
        `Customers#${id}`,
        `UPDATE Customers SET
          Name = ?, ExternalName = ?, Email = ?, Phone = ?, Address = ?, Website = ?,
          ContactPerson = ?, ContactEmail = ?, ContactPhone = ?, Notes = ?
         WHERE Id = ?`,
        [
          `Customer ${pad(id)}`,
          `EXT-CUST-${pad(id)}`,
          `customer${id}@example.invalid`,
          `+1000000${pad(id, 4)}`,
          `${100 + (id % 800)} Demo Street`,
          `https://example.invalid/customer/${id}`,
          `Contact ${pad(id)}`,
          `contact${id}@example.invalid`,
          `+1000001${pad(id, 4)}`,
          null,
          id,
        ]
      );
    }

    // --- Projects ---
    const [projects] = await conn.execute('SELECT Id FROM Projects ORDER BY Id');
    for (const row of projects) {
      const id = row.Id;
      enqueue(
        `Projects#${id}`,
        `UPDATE Projects SET
          ProjectName = ?, Description = ?,
          GitHubOwner = NULL, GitHubRepo = NULL, GiteaOwner = NULL, GiteaRepo = NULL
         WHERE Id = ?`,
        [`Project ${pad(id)}`, `Demo project ${pad(id)}.`, id]
      );
    }

    // --- Tasks ---
    const [tasks] = await conn.execute('SELECT Id FROM Tasks ORDER BY Id');
    for (const row of tasks) {
      const id = row.Id;
      enqueue(
        `Tasks#${id}`,
        `UPDATE Tasks SET TaskName = ?, Description = ?, JiraIssueKey = NULL WHERE Id = ?`,
        [`Task ${pad(id)}`, `<p>Demo task description ${pad(id)}.</p>`, id]
      );
    }

    // --- Tickets ---
    const [tickets] = await conn.execute('SELECT Id FROM Tickets ORDER BY Id');
    for (const row of tickets) {
      const id = row.Id;
      enqueue(
        `Tickets#${id}`,
        `UPDATE Tickets SET Title = ?, Description = ?, ExternalTicketId = NULL WHERE Id = ?`,
        [`Ticket ${pad(id)}`, `<p>Demo ticket description ${pad(id)}.</p>`, id]
      );
    }

    // --- Applications / Products ---
    const [apps] = await conn.execute('SELECT Id FROM Applications ORDER BY Id');
    for (const row of apps) {
      const id = row.Id;
      enqueue(
        `Applications#${id}`,
        `UPDATE Applications SET Name = ?, Description = ?, RepositoryUrl = NULL WHERE Id = ?`,
        [`Application ${pad(id)}`, `Demo application ${pad(id)}.`, id]
      );
    }
    const [products] = await conn.execute('SELECT Id FROM Products ORDER BY Id');
    for (const row of products) {
      const id = row.Id;
      enqueue(
        `Products#${id}`,
        `UPDATE Products SET Name = ?, Description = ? WHERE Id = ?`,
        [`Product ${pad(id)}`, `Demo product ${pad(id)}.`, id]
      );
    }
    } // end !USERS_ONLY (entities above Users)

    // --- Users (always: rewrite Username + Email) ---
    const [users] = await conn.execute(
      'SELECT Id, Username, Email, IsAdmin, UserType FROM Users ORDER BY Id'
    );
    const adminRows = users.filter((row) => Number(row.IsAdmin) === 1);
    const preferredPrimary = adminRows.find((row) =>
      String(row.Username || '')
        .toLowerCase()
        .includes('seca.adegas')
    );
    const primaryAdminId = preferredPrimary?.Id ?? adminRows[0]?.Id ?? null;
    let adminOrdinal = 1;

    for (const row of users) {
      const id = row.Id;
      const first = pick(FIRST_NAMES, id);
      const last = pick(LAST_NAMES, id * 7 + 3);
      const isAdmin = Number(row.IsAdmin) === 1;
      let username;
      let email;
      if (isAdmin && id === primaryAdminId) {
        username = 'admin';
        email = 'admin@example.invalid';
      } else if (isAdmin) {
        adminOrdinal += 1;
        username = `admin${adminOrdinal}`;
        email = `admin${adminOrdinal}@example.invalid`;
      } else if (String(row.UserType) === 'customer') {
        username = `customer${id}`;
        email = `customer${id}@example.invalid`;
      } else {
        username = `user${id}`;
        email = `user${id}@example.invalid`;
      }
      enqueue(
        `Users#${id} → ${username}`,
        `UPDATE Users SET Username = ?, Email = ?, FirstName = ?, LastName = ?, JiraId = NULL WHERE Id = ?`,
        [username, email, first, last, id]
      );
    }

    if (!USERS_ONLY) {
    // --- Call records / memos / expenses / sprints / milestones / tags / recurring ---
    const [calls] = await conn.execute('SELECT Id FROM CallRecords ORDER BY Id');
    for (const row of calls) {
      const id = row.Id;
      enqueue(
        `CallRecords#${id}`,
        `UPDATE CallRecords SET Participants = ?, Subject = ?, Notes = ? WHERE Id = ?`,
        [`Participant A, Participant B`, `Call ${pad(id)}`, `Demo call notes.`, id]
      );
    }

    const [memos] = await conn.execute('SELECT Id FROM Memos ORDER BY Id');
    for (const row of memos) {
      const id = row.Id;
      enqueue(
        `Memos#${id}`,
        `UPDATE Memos SET Title = ?, Content = ? WHERE Id = ?`,
        [`Memo ${pad(id)}`, `<p>Demo memo ${pad(id)}.</p>`, id]
      );
    }

    const [expenses] = await conn.execute('SELECT Id FROM Expenses ORDER BY Id');
    for (const row of expenses) {
      const id = row.Id;
      enqueue(
        `Expenses#${id}`,
        `UPDATE Expenses SET Title = ?, Description = ?, Vendor = ? WHERE Id = ?`,
        [`Expense ${pad(id)}`, `Demo expense.`, `Vendor ${pad(id)}`, id]
      );
    }

    const [sprints] = await conn.execute('SELECT Id FROM Sprints ORDER BY Id');
    for (const row of sprints) {
      const id = row.Id;
      enqueue(
        `Sprints#${id}`,
        `UPDATE Sprints SET Name = ?, Goal = ? WHERE Id = ?`,
        [`Sprint ${pad(id)}`, `Demo sprint goal.`, id]
      );
    }

    const [milestones] = await conn.execute('SELECT Id FROM ProjectMilestones ORDER BY Id');
    for (const row of milestones) {
      const id = row.Id;
      enqueue(
        `ProjectMilestones#${id}`,
        `UPDATE ProjectMilestones SET Name = ?, Description = ? WHERE Id = ?`,
        [`Milestone ${pad(id)}`, `Demo milestone.`, id]
      );
    }

    const [tags] = await conn.execute('SELECT Id FROM Tags ORDER BY Id');
    for (const row of tags) {
      const id = row.Id;
      enqueue(
        `Tags#${id}`,
        `UPDATE Tags SET Name = ?, Description = ? WHERE Id = ?`,
        [`Tag ${pad(id)}`, null, id]
      );
    }

    const [recurring] = await conn.execute('SELECT Id FROM RecurringAllocations ORDER BY Id');
    for (const row of recurring) {
      const id = row.Id;
      enqueue(
        `RecurringAllocations#${id}`,
        `UPDATE RecurringAllocations SET Title = ?, Description = ? WHERE Id = ?`,
        [`Recurring ${pad(id)}`, `Demo recurring block.`, id]
      );
    }

    // --- Comments / email queue ---
    enqueue(
      'TaskComments (bulk)',
      `UPDATE TaskComments SET Comment = CONCAT('Demo comment #', Id)`
    );
    enqueue(
      'TicketComments (bulk)',
      `UPDATE TicketComments SET Comment = CONCAT('Demo ticket comment #', Id)`
    );
    enqueue(
      'EmailTaskQueue (bulk)',
      `UPDATE EmailTaskQueue SET
         FromEmail = CONCAT('sender', Id, '@example.invalid'),
         ToEmail = CONCAT('inbox', Id, '@example.invalid'),
         Subject = CONCAT('Queued email #', Id),
         BodyText = 'Demo email body.',
         BodyHtml = '<p>Demo email body.</p>'`
    );

    // --- Branding / company name ---
    enqueue(
      'SystemSettings companyName',
      `UPDATE SystemSettings SET SettingValue = ? WHERE SettingKey = ?`,
      ['Demo Company', 'companyName']
    );
    } // end !USERS_ONLY (entities below Users)

    console.log(`Planned statements: ${plan.length}`);
    const sample = plan.slice(0, 8);
    for (const step of sample) {
      console.log(`  - ${step.label}`);
    }
    if (plan.length > sample.length) {
      console.log(`  … +${plan.length - sample.length} more`);
    }
    console.log('');
    console.log('NOT covered (external / encrypted):');
    console.log('  - Outlook / Microsoft Graph calendar event titles (live API)');
    console.log('  - Encrypted integration secrets (Jira/GitHub/SMTP/Azure keys)');
    console.log('  - Binary attachments / uploaded images');
    console.log('');

    if (!APPLY) {
      console.log('Dry-run only. Re-run with --apply after backup to write.');
      return;
    }

    await conn.beginTransaction();
    let ok = 0;
    try {
      for (const step of plan) {
        await conn.execute(step.sql, step.params || []);
        ok += 1;
      }
      await conn.commit();
      console.log(`Applied ${ok} statements successfully.`);
      console.log('Hard-refresh the app. For Outlook calendar titles use docs-obfuscate-outlook-in-page.js when capturing screenshots.');
    } catch (error) {
      await conn.rollback();
      throw error;
    }
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
