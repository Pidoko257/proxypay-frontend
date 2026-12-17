#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Read the ISSUES.md file
const issuesFile = path.join(__dirname, 'ISSUES.md');
const content = fs.readFileSync(issuesFile, 'utf-8');

// Parse issues from markdown
const issueRegex = /\*\*([^*]+)\*\*\s*-\s*([^.]+)\..*?\*Proposed Fix:\s*([^*]+)\*/g;
const issues = [];
let match;

while ((match = issueRegex.exec(content)) !== null) {
  issues.push({
    title: match[1].trim(),
    description: match[2].trim(),
    proposedFix: match[3].trim()
  });
}

console.log(`Found ${issues.length} issues total`);

// Get already created issues to skip them
let createdIssues = new Set();
try {
  const response = execSync('gh issue list --limit 1000 --json title', { encoding: 'utf-8' });
  const data = JSON.parse(response);
  createdIssues = new Set(data.map(issue => issue.title));
  console.log(`Already created: ${createdIssues.size} issues`);
} catch (e) {
  console.log('Could not fetch existing issues');
}

// Filter out already created issues
const issuesToCreate = issues.filter(issue => !createdIssues.has(issue.title));
console.log(`Issues to create: ${issuesToCreate.length}`);

// Create issues without labels (to avoid label not found errors)
let created = 0;
let failed = 0;

issuesToCreate.forEach((issue, index) => {
  const body = `${issue.description}\n\n## Proposed Fix\n${issue.proposedFix}`;
  
  try {
    const command = `gh issue create --title "${escapeQuotes(issue.title)}" --body "${escapeQuotes(body)}"`;
    execSync(command, { stdio: 'pipe' });
    created++;
    console.log(`[${index + 1}/${issuesToCreate.length}] ✓ ${issue.title.substring(0, 60)}`);
  } catch (e) {
    failed++;
    console.error(`[${index + 1}/${issuesToCreate.length}] ✗ ${issue.title.substring(0, 60)}`);
  }
});

console.log(`\n${'='.repeat(70)}`);
console.log(`✓ Successfully created: ${created} new issues`);
if (failed > 0) {
  console.log(`✗ Failed: ${failed} issues`);
}
console.log(`Total issues in repo: ${createdIssues.size + created}`);

function escapeQuotes(str) {
  return str.replace(/"/g, '\\"').replace(/\$/g, '\\$').replace(/`/g, '\\`');
}
