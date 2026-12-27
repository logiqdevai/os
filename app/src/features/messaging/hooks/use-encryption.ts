import { useQuery } from "@tanstack/react-query";
import * as service from "../services/messaging.services";
import { MESSAGING_KEY } from "./use-messaging";

/** 12 §56 End-to-end encryption: my key bundle (still wrapped) and the key state of one conversation. */
export const encryptionKeys = {
    root: [...MESSAGING_KEY, "encryption"] as const,
    mine: [...MESSAGING_KEY, "encryption", "me"] as const,
    channel: (id: string) => [...MESSAGING_KEY, "encryption", "channel", id] as const,
    verifications: [...MESSAGING_KEY, "encryption", "verifications"] as const,
};

export const useMyEncryptionKeys = (enabled = true) => useQuery({ queryKey: encryptionKeys.mine, queryFn: service.getMyEncryptionKeys, staleTime: 60_000, enabled });

export const useChannelEncryption = (channelId: string | undefined, enabled = true) =>
    useQuery({ queryKey: encryptionKeys.channel(channelId ?? ""), queryFn: () => service.getChannelEncryption(channelId as string), enabled: !!channelId && enabled, staleTime: 30_000 });

/** My safety-code verification marks (raw; the E2EE context checks the signatures). */
export const useKeyVerifications = (enabled = true) => useQuery({ queryKey: encryptionKeys.verifications, queryFn: service.getKeyVerifications, staleTime: 60_000, enabled });
