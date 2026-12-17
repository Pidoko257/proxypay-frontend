#!/usr/bin/env python3

import re
import subprocess
import sys
from pathlib import Path

# Read the ISSUES.md file
issues_file = Path(__file__).parent / 'ISSUES.md'
content = issues_file.read_text(encoding='utf-8')

# Parse issues from markdown
# Pattern: **Title** - description. *Proposed Fix: fix text*
pattern = r'\*\*([^*]+)\*\*\s*-\s*([^.]+)\..*?\*Proposed Fix:\s*([^*]+)\*'
matches = re.finditer(pattern, content, re.DOTALL)

issues = []
for match in matches:
    issues.append({
        'title': match.group(1).strip(),
        'description': match.group(2).strip(),
        'proposed_fix': match.group(3).strip()
    })

print(f"Found {len(issues)} issues to create")

# Check if gh CLI is available
try:
    subprocess.run(['gh', '--version'], capture_output=True, check=True)
except (FileNotFoundError, subprocess.CalledProcessError):
    print("Error: GitHub CLI (gh) is not installed.")
    print("Install from: https://cli.github.com/")
    sys.exit(1)

# Check authentication
try:
    subprocess.run(['gh', 'auth', 'status'], capture_output=True, check=True)
except subprocess.CalledProcessError:
    print("Error: Not authenticated with GitHub. Run: gh auth login")
    sys.exit(1)

def escape_for_shell(s):
    """Escape string for shell command"""
    return s.replace('"', '\\"').replace('$', '\\$').replace('`', '\\`')

def determine_labels(title):
    """Determine labels based on title keywords"""
    labels = []
    title_lower = title.lower()
    
    if any(word in title_lower for word in ['race', 'concurrent', 'async']):
        labels = ['bug', 'concurrency']
    elif any(word in title_lower for word in ['performance', 'slow', 'memory', 'render']):
        labels = ['performance']
    elif any(word in title_lower for word in ['security', 'token', 'xss', 'csrf', 'sanitize']):
        labels = ['security']
    elif any(word in title_lower for word in ['accessibility', 'screen reader', 'aria', 'keyboard']):
        labels = ['accessibility']
    elif any(word in title_lower for word in ['mobile', 'responsive', 'touch']):
        labels = ['mobile']
    elif any(word in title_lower for word in ['api', 'request', 'network', 'offline']):
        labels = ['api']
    elif any(word in title_lower for word in ['type', 'typescript', 'validation']):
        labels = ['type-safety']
    elif any(word in title_lower for word in ['test', 'coverage', 'mock']):
        labels = ['testing']
    else:
        labels = ['bug']
    
    return ','.join(labels)

created = 0
failed = 0
failed_issues = []

for idx, issue in enumerate(issues, 1):
    title = issue['title']
    description = issue['description']
    proposed_fix = issue['proposed_fix']
    labels = determine_labels(title)
    
    # Build the issue body
    body = f"{description}\n\n## Proposed Fix\n{proposed_fix}"
    
    # Escape for shell
    title_escaped = escape_for_shell(title)
    body_escaped = escape_for_shell(body)
    labels_escaped = escape_for_shell(labels)
    
    # Create the GitHub issue
    cmd = f'gh issue create --title "{title_escaped}" --body "{body_escaped}" --label "{labels_escaped}"'
    
    try:
        subprocess.run(cmd, shell=True, capture_output=True, check=True, cwd=str(Path(__file__).parent))
        created += 1
        print(f"[{idx:3d}/{len(issues)}] ✓ {title[:60]}")
    except subprocess.CalledProcessError as e:
        failed += 1
        failed_issues.append(title)
        print(f"[{idx:3d}/{len(issues)}] ✗ {title[:60]}")

print(f"\n{'='*70}")
print(f"✓ Successfully created: {created} issues")
if failed > 0:
    print(f"✗ Failed: {failed} issues")
    if failed < 20:
        print("\nFailed issues:")
        for issue in failed_issues:
            print(f"  - {issue}")
