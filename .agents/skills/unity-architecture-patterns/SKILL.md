---
name: unity-architecture-patterns
description: ScriptableObject Event Channels, Service Locator, Finite State Machines (FSM), and Object Pooling for Unity 6.5
---

# Unity Architecture & Clean Code Patterns

## 1. ScriptableObject Event Channels (Decoupled Messaging)
Instead of hardcoupling Singletons, use ScriptableObjects as Event Channels for game-wide events:

```csharp
using UnityEngine;
using UnityEngine.Events;

[CreateAssetMenu(fileName = "SO_VoidEventChannel", menuName = "Events/Void Event Channel")]
public class SO_VoidEventChannel : ScriptableObject
{
    public UnityAction OnEventRaised;

    public void RaiseEvent()
    {
        OnEventRaised?.Invoke();
    }
}
```

## 2. Object Pooling Native (`UnityEngine.Pool`)
Always use Unity's native `ObjectPool<T>` for high-frequency objects (bullets, particles, enemies):

```csharp
using UnityEngine;
using UnityEngine.Pool;

public class BulletPool : MonoBehaviour
{
    [SerializeField] private Bullet bulletPrefab;
    private ObjectPool<Bullet> pool;

    private void Awake()
    {
        pool = new ObjectPool<Bullet>(
            createFunc: () => Instantiate(bulletPrefab),
            actionOnGet: (b) => b.gameObject.SetActive(true),
            actionOnRelease: (b) => b.gameObject.SetActive(false),
            actionOnDestroy: (b) => Destroy(b.gameObject),
            collectionCheck: false,
            defaultCapacity: 20,
            maxSize: 100
        );
    }

    public Bullet Get() => pool.Get();
    public void Release(Bullet b) => pool.Release(b);
}
```

## 3. Finite State Machine (FSM) Pattern
Decouple State logic into clean State interfaces (`IState`) for Characters and Enemies.
