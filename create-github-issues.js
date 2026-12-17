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

console.log(`Found ${issues.length} issues to create`);

// Check if gh CLI is available
try {
  execSync('gh --version', { stdio: 'ignore' });
} catch (e) {
  console.error('GitHub CLI (gh) is not installed. Please install it first.');
  console.error('Visit: https://cli.github.com/');
  process.exit(1);
}

// Check if authenticated
try {
  execSync('gh auth status', { stdio: 'ignore' });
} catch (e) {
  console.error('Not authenticated with GitHub. Run: gh auth login');
  process.exit(1);
}

// Create issues one by one
let created = 0;
let failed = 0;

issues.forEach((issue, index) => {
  const body = `${issue.description}\n\n## Proposed Fix\n${issue.proposedFix}`;
  const labels = determineLabelFromTitle(issue.title);
  
  try {
    const command = `gh issue create --title "${escapeQuotes(issue.title)}" --body "${escapeQuotes(body)}" --label "${labels}"`;
    execSync(command);
    created++;
    console.log(`[${index + 1}/${issues.length}] ✓ Created: ${issue.title.substring(0, 50)}...`);
  } catch (e) {
    failed++;
    console.error(`[${index + 1}/${issues.length}] ✗ Failed: ${issue.title.substring(0, 50)}...`);
  }
});

console.log(`\n✓ Successfully created: ${created} issues`);
if (failed > 0) {
  console.log(`✗ Failed: ${failed} issues`);
}

function escapeQuotes(str) {
  return str.replace(/"/g, '\\"');
}

function determineLabelFromTitle(title) {
  // Determine labels based on keywords in title
  const labels = [];
  
  if (title.includes('race') || title.includes('concurrent') || title.includes('async')) {
    labels.push('bug');
    labels.push('concurrency');
  } else if (title.includes('performance') || title.includes('slow') || title.includes('memory')) {
    labels.push('performance');
  } else if (title.includes('security') || title.includes('token') || title.includes('XSS')) {
    labels.push('security');
  } else if (title.includes('accessibility') || title.includes('screen reader')) {
    labels.push('accessibility');
  } else if (title.includes('mobile') || title.includes('responsive')) {
    labels.push('mobile');
  } else if (title.includes('error') || title.includes('exception')) {
    labels.push('bug');
  } else if (title.includes('API')) {
    labels.push('api');
  } else if (title.includes('type') || title.includes('TypeScript')) {
    labels.push('type-safety');
  } else {
    labels.push('bug');
  }
  
  return labels.join(',');
}
