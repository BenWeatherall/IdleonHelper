// The game's debug port (ADR 0079): attaches to the game's page and runs small
// functions there that read its state.
//
// The port could also change the game. Nothing here may do that: this module
// sends only the calls below, and every function given to `read` only reads.
// Add none that sets a value, calls one of the game's own functions or sends
// input. The tests beside the readers hold them to it.

/** The port of the launch option. */
export const DEBUG_PORT = 43_917;

/** Attaching took 90 ms on the live game. */
const ATTACH_MS = 3000;

/** The page of the installed game, and of no other program on this port. */
const GAME_PAGE = "/resources/app.asar/distBuild/app.html";

/** Finds the game's engine class among the variables of one closure. */
const FIND_ENGINE = `function () {
  const scope = this.object;
  for (const name in scope) {
    const value = scope[name];
    if (typeof value === "function" && value.__name__ === "com.stencyl.Engine") {
      return value;
    }
  }
  return null;
}`;

type Remote = { type?: string; objectId?: string; value?: unknown };
type Property = { name: string; value?: Remote & { description?: string } };
/** The calls this module may send. */
type Calls = {
  "Runtime.enable": object;
  "Runtime.evaluate": { result: Remote };
  "Runtime.getProperties": {
    result: Property[];
    internalProperties?: Property[];
  };
  "Runtime.callFunctionOn": { result: Remote; exceptionDetails?: object };
  "DOMDebugger.getEventListeners": {
    listeners: { type: string; handler?: Remote }[];
  };
};

type Message = {
  id?: number;
  method?: string;
  params?: { context?: { id: number } };
  result?: unknown;
  error?: { message: string };
};

export type Session = {
  /** Runs one of our functions in the page, with the engine class as `this`,
   *  and answers what it returns. It must only read. */
  read: <T>(functionDeclaration: string) => Promise<T>;
  close: () => void;
  /** Resolves once the game or the page is gone. */
  closed: Promise<void>;
};

/** No answer in time: the game may only be slow. */
export class LateAnswer extends Error {}

export const within = async <T>(ms: number, work: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new LateAnswer(`no answer in ${ms} ms`)),
      ms
    );
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
};

/** The address of the game's page. It is put together here, so that what
 *  answers on the port cannot send the app to another one. */
const pageAddress = async (port: number): Promise<string> => {
  const reply = await fetch(`http://127.0.0.1:${port}/json`, {
    signal: AbortSignal.timeout(ATTACH_MS),
  });
  const pages = (await reply.json()) as {
    id?: string;
    type?: string;
    url?: string;
  }[];
  const page = pages.find(
    ({ type, url }) => type === "page" && url?.endsWith(GAME_PAGE)
  );
  if (page?.id === undefined || !/^[\w-]+$/.test(page.id)) {
    throw new Error("the game's page is not on the debug port");
  }
  return `ws://127.0.0.1:${port}/devtools/page/${page.id}`;
};

/** Attaches to the game's page. `check` is a read that fails until the game is
 *  far enough. Rejects when there is no such page, or not yet. */
export const attach = async (port: number, check: string): Promise<Session> => {
  const socket = new WebSocket(await pageAddress(port));
  const pending = new Map<
    number,
    { resolve: (result: unknown) => void; reject: (error: Error) => void }
  >();
  const contexts: number[] = [];
  let lastId = 0;

  const closed = new Promise<void>((resolve) => {
    socket.addEventListener("close", () => {
      for (const { reject } of pending.values()) {
        reject(new Error("the debug port closed"));
      }
      pending.clear();
      resolve();
    });
  });
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(String(data)) as Message;
    if (message.id === undefined) {
      const context = message.params?.context;
      if (
        message.method === "Runtime.executionContextCreated" &&
        context !== undefined
      ) {
        contexts.push(context.id);
      }
      return;
    }
    const call = pending.get(message.id);
    pending.delete(message.id);
    if (message.error === undefined) {
      call?.resolve(message.result);
    } else {
      call?.reject(new Error(message.error.message));
    }
  });

  const call = <K extends keyof Calls>(
    method: K,
    params: object = {}
  ): Promise<Calls[K]> =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      pending.set(id, {
        resolve: resolve as (result: unknown) => void,
        reject,
      });
      socket.send(JSON.stringify({ id, method, params }));
    });

  const propertiesOf = (objectId: string) =>
    call("Runtime.getProperties", { objectId, ownProperties: true });

  /** The game's page is a frame in the app's page: the one with its script. */
  const gameWindow = async (): Promise<string> => {
    for (const contextId of contexts) {
      const { result } = await call("Runtime.evaluate", {
        contextId,
        // Without a group no listener comes with its function.
        objectGroup: "idleon-helper",
        expression:
          'typeof lime === "object" && lime.$scripts && lime.$scripts.N ? window : null',
      });
      if (result.objectId !== undefined) {
        return result.objectId;
      }
    }
    throw new Error("the game's script is not loaded");
  };

  /** The engine is in no global. The game's own key listener was made in the
   *  closure that holds it, and a debugger sees what a function closes over. */
  const findEngine = async (): Promise<string> => {
    const { listeners } = await call("DOMDebugger.getEventListeners", {
      objectId: await gameWindow(),
    });
    for (const { type, handler } of listeners) {
      if (type !== "keydown" || handler?.objectId === undefined) {
        continue;
      }
      const { internalProperties = [] } = await propertiesOf(handler.objectId);
      const scopes = internalProperties.find(
        ({ name }) => name === "[[Scopes]]"
      )?.value?.objectId;
      if (scopes === undefined) {
        continue;
      }
      for (const { value } of (await propertiesOf(scopes)).result) {
        if (
          value?.objectId === undefined ||
          !value.description?.startsWith("Closure")
        ) {
          continue;
        }
        const { result } = await call("Runtime.callFunctionOn", {
          objectId: value.objectId,
          objectGroup: "idleon-helper",
          functionDeclaration: FIND_ENGINE,
        });
        if (result.type === "function" && result.objectId !== undefined) {
          return result.objectId;
        }
      }
    }
    throw new Error("the game's engine is not found");
  };

  const open = async (): Promise<Session> => {
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener("open", () => resolve());
      socket.addEventListener("error", () =>
        reject(new Error("the debug port does not answer"))
      );
    });
    await call("Runtime.enable");
    const engine = await findEngine();
    const read = async <T>(functionDeclaration: string): Promise<T> => {
      const { result, exceptionDetails } = await call(
        "Runtime.callFunctionOn",
        {
          objectId: engine,
          functionDeclaration,
          returnByValue: true,
        }
      );
      if (exceptionDetails !== undefined) {
        throw new Error("the game's state cannot be read");
      }
      return result.value as T;
    };
    // The game makes its engine some seconds after its script has loaded.
    await read(check);
    return { read, closed, close: () => socket.close() };
  };

  try {
    return await within(ATTACH_MS, open());
  } catch (error) {
    socket.close();
    throw error;
  }
};
