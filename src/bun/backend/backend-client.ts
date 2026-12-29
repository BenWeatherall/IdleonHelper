// Wires the live Game adapter to the backend child process and reports the
// backend's status to the view. The protocol itself lives in
// game/protocol.ts and game/live-game.ts.

import { errorMessage } from "../../shared/error-message";
import type { ConnectionStatus } from "../../types/scripts";
import { createGameControl } from "../game/game-control";
import { resolveImagePath } from "../game/image-path";
import { createLiveConnection } from "../game/live-game";
import { createScreenReader } from "../game/open-screen";
import { assetsDir } from "../paths";
import { logger } from "../utils/index";
import { startBackend, writeToBackend } from "./backend-process";

export type { ConnectionStatus };

let connectionStatus: ConnectionStatus = "connecting";
let lastError: string | null = null;

type StatusChangeCallback = (
  status: ConnectionStatus,
  error: string | null
) => void;
let statusChangeCallback: StatusChangeCallback | null = null;

export const onStatusChange = (callback: StatusChangeCallback): void => {
  statusChangeCallback = callback;
  callback(connectionStatus, lastError);
};

const setStatus = (status: ConnectionStatus, error: string | null): void => {
  connectionStatus = status;
  lastError = error;
  statusChangeCallback?.(status, error);
};

const screenReader = createScreenReader();

const connection = createLiveConnection({
  send: writeToBackend,
  resolveImage: (image) => resolveImagePath(image, assetsDir()),
  openScreen: screenReader.read,
  whereabouts: screenReader.readWhereabouts,
  traps: screenReader.readTraps,
  compass: screenReader.readCompass,
  boss: screenReader.readBoss,
  farming: screenReader.readFarming,
  bags: screenReader.readBags,
  summoning: screenReader.readSummoning,
  alchemy: screenReader.readAlchemy,
  cards: screenReader.readCards,
  afkInfo: screenReader.readAfkInfo,
  research: screenReader.readResearch,
  sushi: screenReader.readSushi,
  weeklyBattle: screenReader.readWeeklyBattle,
  emperor: screenReader.readEmperor,
  upgrades: screenReader.readUpgrades,
  // Called inside the Run's context, so the entry is tagged with the Run.
  log: ({ level, message }) => logger[level](`[Backend] ${message}`),
});

/** The live Game adapter over the backend's stdio. */
export const liveGameAdapter = connection.adapter;

/**
 * What the app does to the live game itself, for the engine's own use: no
 * Script and no Probe gets it.
 */
export const liveGameControl = createGameControl(connection);

/** The live Probe calls for a Run (ADR 0006). */
export const liveProbe = connection.probe;

export const initializeBackend = async (): Promise<void> => {
  logger.log("Initializing backend...");
  setStatus("connecting", null);
  try {
    await startBackend({
      onLine: connection.receive,
      onExit: (code) => {
        const reason = `Backend exited with code ${code}`;
        connection.close(reason);
        setStatus("error", reason);
      },
    });
    setStatus("connected", null);
    logger.log("Backend initialization completed");
  } catch (error) {
    setStatus("error", errorMessage(error));
    throw error;
  }
};

export const getConnectionStatus = (): ConnectionStatus => connectionStatus;

export const getLastError = (): string | null => lastError;
