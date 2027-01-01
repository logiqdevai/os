/** Encrypted content a message or draft carries (validated by the DTO). */
export interface EncryptedInput {
    ciphertext: string;
    iv: string;
    epoch: number;
    sender_key_id?: string;
}

export interface MemberUser {
    user_id: string;
    membership_id: string | null;
    name: string;
    /** Guest or external participant: cannot take part in encrypted conversations yet (12 §56). */
    external: boolean;
}
