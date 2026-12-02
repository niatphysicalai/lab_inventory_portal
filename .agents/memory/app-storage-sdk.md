---
name: App Storage SDK compatibility
description: Why the portal keeps the storage SDK compatible with the Replit sidecar credential template
---

Use an SDK version compatible with the App Storage skill's unmodified sidecar credential template.
Do not assume the newest major version is compatible.

**Why:** During this migration, the storage SDK's ninth major version rejected the template's empty
project identifier at runtime even though compilation passed. The seventh major version successfully
performed a private-object read with the same template and credentials.

**How to apply:** When upgrading the storage SDK or its authentication dependencies, perform an actual
private-object read (a missing object should return null) before accepting the upgrade. Do not weaken
authentication, invent a project identifier, or switch to local storage to hide the incompatibility.
