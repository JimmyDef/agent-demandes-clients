/**
 * Lance l'agent pour n8n : `npm run n8n:agent`. Il rejoue ses réponses enregistrées, sans clé d'API.
 *
 * Il n'écoute que là où Docker sait le joindre : la boucle locale avec Docker Desktop, l'adresse du
 * pont de Docker sous Linux. Écouter partout (0.0.0.0) marcherait aussi, mais ouvrirait le serveur
 * de développement à tous les appareils du réseau.
 */
import { execFileSync, spawn } from "node:child_process";

import { AUTHORIZATION } from "./jeton";

const docker = (...args: string[]) => execFileSync("docker", args, { encoding: "utf8" }).trim();

const onLinux =
  process.platform === "linux" && docker("info", "--format", "{{.OperatingSystem}}") !== "Docker Desktop";
const host = onLinux
  ? docker("network", "inspect", "bridge", "--format", "{{(index .IPAM.Config 0).Gateway}}")
  : "127.0.0.1";

spawn("next", ["dev", "-H", host, "-p", "3210"], {
  stdio: "inherit",
  env: { ...process.env, AGENT_TOKEN: AUTHORIZATION.replace("Bearer ", ""), AGENT_REPLAY: "1" },
}).on("exit", (code) => process.exit(code ?? 0));
