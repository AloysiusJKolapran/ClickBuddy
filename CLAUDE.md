# ClickBuddy

@CONTEXT.md

## Keep CONTEXT.md current

CONTEXT.md is the record this project could be rebuilt from. Update it in the same piece of work, without being asked, whenever:

- the user makes or changes a decision: add it to section 3 with the reason, and mark it **User**
- behaviour, structure, storage, permissions, models, limits or build steps change
- something in section 10 is tested, fixed, found or released

Replace what is out of date instead of adding a second version. If a decision is reversed, change its row and say what it replaced. Update the "Last updated" line. Check facts against the code before writing them.

Include CONTEXT.md in the same commit as the change. The user has asked for updates to this file to be pushed to the `public` remote. That does not cover unfinished code: pushing to `main` there updates the live website, so ask before pushing anything else the user hasn't approved.

The repository is public. Never write keys, email addresses or private details in either file.
