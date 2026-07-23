import Anthropic from "@anthropic-ai/sdk";

export const CLAUDE_MODEL = "claude-opus-4-8";

const client = new Anthropic();

export interface ParsedInvoiceLineItem {
    description: string;
    amount: number;
}

export interface ParsedInvoice {
    vendorOrClientName: string;
    invoiceNumber: string | null;
    date: string | null;
    lineItems: ParsedInvoiceLineItem[];
    subtotal: number | null;
    vatPercent: number | null;
    vatAmount: number | null;
    totalAmount: number;
    paymentTerms: string | null;
}

const INVOICE_SCHEMA = {
    type: "object",
    properties: {
        vendorOrClientName: { type: "string", description: "The vendor (for bills received) or client (for invoices sent) name" },
        invoiceNumber: { type: ["string", "null"] },
        date: { type: ["string", "null"], description: "ISO 8601 date, YYYY-MM-DD" },
        lineItems: {
            type: "array",
            items: {
                type: "object",
                properties: {
                    description: { type: "string" },
                    amount: { type: "number" },
                },
                required: ["description", "amount"],
                additionalProperties: false,
            },
        },
        subtotal: { type: ["number", "null"] },
        vatPercent: { type: ["number", "null"], description: "VAT/tax rate as a percentage, e.g. 5 for 5%" },
        vatAmount: { type: ["number", "null"] },
        totalAmount: { type: "number" },
        paymentTerms: { type: ["string", "null"] },
    },
    required: [
        "vendorOrClientName", "invoiceNumber", "date", "lineItems",
        "subtotal", "vatPercent", "vatAmount", "totalAmount", "paymentTerms",
    ],
    additionalProperties: false,
};

export type InvoiceFileMediaType = "application/pdf" | "image/jpeg" | "image/png";

export const ALLOWED_INVOICE_FILE_TYPES: InvoiceFileMediaType[] = ["application/pdf", "image/jpeg", "image/png"];

export function isInvoiceFileMediaType(type: string): type is InvoiceFileMediaType {
    return (ALLOWED_INVOICE_FILE_TYPES as string[]).includes(type);
}

export async function parseInvoiceFile(base64Data: string, mediaType: InvoiceFileMediaType): Promise<ParsedInvoice> {
    const fileBlock: Anthropic.Messages.ContentBlockParam =
        mediaType === "application/pdf"
            ? { type: "document", source: { type: "base64", media_type: mediaType, data: base64Data } }
            : { type: "image", source: { type: "base64", media_type: mediaType, data: base64Data } };

    const response = await client.messages.create({
        model: CLAUDE_MODEL,
        max_tokens: 4096,
        output_config: {
            format: { type: "json_schema", schema: INVOICE_SCHEMA },
        },
        messages: [
            {
                role: "user",
                content: [
                    fileBlock,
                    {
                        type: "text",
                        text: "Extract this invoice's details. Use null for any field you can't find. Dates must be ISO 8601 (YYYY-MM-DD). Amounts are plain numbers with no currency symbols or commas.",
                    },
                ],
            },
        ],
    });

    const textBlock = response.content.find(
        (block): block is Anthropic.TextBlock => block.type === "text"
    );
    if (!textBlock) {
        throw new Error("Claude did not return structured invoice data");
    }

    return JSON.parse(textBlock.text) as ParsedInvoice;
}
