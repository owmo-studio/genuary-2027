---
agent: ""
libraries: []
algorithmic: false
---

Start with what the piece is and how the prompt was interpreted, in a sentence or two.

## features

List what changes each time, and what people can do with it.

## how it works

Explain the system in the order it runs. Cover the idea first, then the code that carries it out.

```ts
engine.entityManager.register({
    fixedUpdate({deltaTime}) {
        // Move the system forward one step.
    },
    execute({resolution}) {
        // Draw its current state.
    },
});
```

## what's worth keeping

List the techniques from this day that would be useful in another piece, and where each one stops working well.
