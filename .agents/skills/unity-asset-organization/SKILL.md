---
name: unity-asset-organization
description: Asset folder structure, naming conventions, and prefab organization best practices for Unity 6.5
---

# Unity Asset Organization & Naming Conventions

## Folder Structure
All project-specific assets MUST be stored inside `Assets/Project/` to prevent cluttering the root and isolating third-party plugins.

```
Assets/
├── Project/              # Project-specific assets (underscore keeps at top)
│   ├── Data/
│   │   ├── Materials/
│   │   ├── Textures/
│   │   ├── Shaders/
│   │   ├── Models/
│   │   ├── VFX/
│   │   ├── Audio/
│   │   │	├── Music/
│   │   │	└── SFX/
│   │   └── Animations/
│   ├── Prefabs/
│   │   ├── UI/
│   │   └── VFX/
│   ├── Scenes/
│   ├── Scripts/
│   │   ├── Core/
│   │   ├── Gameplay/
│   │   ├── UI/
│   │   └── Utils/
│   └── ScriptableObjects/
├── Plugins/               # Third-party plugins, jslib
├── Resources/             # Runtime-loaded assets (use sparingly)
├── StreamingAssets/       # Files copied as-is to build
└── ThirdParty/            # External packages
```

## Naming Conventions & Type Prefixes
- Always use **PascalCase** for all C# scripts and assets.
- **NEVER** use spaces or special characters in filenames (except underscore `_`).

| Type | Prefix | Example Path |
|------|--------|--------------|
| Material | `M_` | `Assets/Project/Data/Materials/M_Metal.mat` |
| Texture | `T_` | `Assets/Project/Data/Textures/T_Wood_D.png` |
| UI Prefab | `UI_` | `Assets/Project/Prefabs/UI/UI_HealthBar.prefab` |
| Animation | `Anim_` | `Assets/Project/Data/Animations/Anim_Run.anim` |
| Animator Controller | `AC_` | `Assets/Project/Data/Animations/AC_Player.controller` |
| ScriptableObject Asset | `SO_` | `Assets/Project/ScriptableObjects/SO_PlayerStats.asset` |
| Audio Clip | `SFX_` / `Music_` | `Assets/Project/Data/Audio/SFX/SFX_Jump.wav` |

## Prefab Variants Pattern
```
Enemy_Base.prefab       # Base prefab
├── Enemy_Goblin.prefab    # Variant
├── Enemy_Skeleton.prefab  # Variant
└── Enemy_Boss.prefab      # Variant
```
