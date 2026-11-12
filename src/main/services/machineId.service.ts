import os from 'os';
import crypto from 'crypto';

export class MachineIdService {
    /**
     * Generates a stable machine fingerprint based on hardware/OS characteristics.
     * Used to bind a license to a specific computer to prevent SQLite file copying.
     * 
     * NOTE: MAC address is intentionally excluded because it changes with
     * VPN connections, docking stations, WiFi vs Ethernet, etc.
     * os.homedir() is used instead as a stable, user-specific identifier.
     */
    public static getMachineId(): string {
        const cpus = os.cpus();
        const cpuModel = cpus.length > 0 ? cpus[0].model : 'unknown';
        const hostname = os.hostname();
        const platform = os.platform();
        const arch = os.arch();
        const homeDir = os.homedir();

        const rawId = `${cpuModel}-${hostname}-${platform}-${arch}-${homeDir}`;
        return crypto.createHash('sha256').update(rawId).digest('hex');
    }
}
