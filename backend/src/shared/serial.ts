/** Ejecuta las tareas de una en una: validar, escribir fuera y aplicar en memoria sin cruzarse. */
export function serial() {
  let queue: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work);
    queue = run.catch(() => undefined);
    return run;
  };
}
