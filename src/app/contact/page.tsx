"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Heart,
  Mail,
  MessageSquare,
  Send,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !subject || !message) {
      toast.error("Please fill in all required fields");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          subject,
          message,
          inquiryType: subject,
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data?.error || "Failed to send message");
      }

      setSubmitted(true);
      toast.success("Message sent! We will reply by email.");
    } catch (err: any) {
      toast.error(err?.message || "Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-background py-12 md:py-16">
      <div className="container mx-auto max-w-5xl px-4 sm:px-6 md:px-8 space-y-8">
        <Link
          href="/home"
          className="inline-flex items-center gap-1.5 type-control font-medium text-[var(--text-secondary)] hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Reader Home
        </Link>

        <div className="grid gap-10 lg:grid-cols-12 items-start">
          {/* Left Column: Direct Channels */}
          <div className="lg:col-span-5 space-y-6">
            <header className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3.5 py-1.5 type-meta font-semibold text-[var(--accent-text)]">
                <MessageSquare className="h-4 w-4" /> Support &amp; Inquiries
              </div>
              <h1 className="type-page-title text-foreground">Get in Touch</h1>
              <p className="type-body text-[var(--text-secondary)]">
                Reach out for account assistance, bug reports, creator partnerships, or formal licensing and DMCA notices.
              </p>
            </header>

            <div className="space-y-3">
              <div className="flex gap-3.5 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-primary">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    General Support
                  </h2>
                  <p className="text-sm mt-0.5 text-[var(--text-secondary)]">
                    creator@vnrscans.com
                  </p>
                </div>
              </div>

              <div className="flex gap-3.5 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-emerald-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Copyright / DMCA
                  </h2>
                  <p className="text-sm mt-0.5 text-[var(--text-secondary)]">
                    creator@vnrscans.com
                  </p>
                </div>
              </div>

              <div className="flex gap-3.5 p-4 rounded-xl border border-[var(--border)] bg-[var(--surface-1)]">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent-secondary)]">
                  <Heart className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                    Creator Relations
                  </h2>
                  <p className="text-sm mt-0.5 text-[var(--text-secondary)]">
                    creator@vnrscans.com
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Accessible Contact Form */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)] p-6 sm:p-8 shadow-sm">
              {submitted ? (
                <div role="status" className="text-center py-10 space-y-4">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h2 className="type-section text-foreground">Message Sent</h2>
                  <p className="type-control text-[var(--text-secondary)] max-w-sm mx-auto">
                    Thank you for reaching out. Our team reviews every submission and replies via email within 48 hours.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-2 min-h-[44px] rounded-xl font-semibold"
                    onClick={() => {
                      setSubmitted(false);
                      setName("");
                      setEmail("");
                      setSubject("");
                      setMessage("");
                    }}
                  >
                    Send Another Message
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-name" className="text-xs font-semibold text-foreground">
                        Your Name <span aria-hidden="true">*</span>
                      </Label>
                      <Input
                        id="contact-name"
                        name="name"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Alex Rivera"
                        required
                        className="h-11 rounded-xl text-sm border-[var(--border)] bg-[var(--surface-2)]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-email" className="text-xs font-semibold text-foreground">
                        Email Address <span aria-hidden="true">*</span>
                      </Label>
                      <Input
                        id="contact-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="alex@example.com"
                        required
                        className="h-11 rounded-xl text-sm border-[var(--border)] bg-[var(--surface-2)]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-subject" className="text-xs font-semibold text-foreground">
                      Inquiry Topic <span aria-hidden="true">*</span>
                    </Label>
                    <Select value={subject} onValueChange={setSubject}>
                      <SelectTrigger
                        id="contact-subject"
                        className="h-11 rounded-xl text-sm border-[var(--border)] bg-[var(--surface-2)] text-left"
                      >
                        <SelectValue placeholder="Choose a topic" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Support">General Support &amp; Accounts</SelectItem>
                        <SelectItem value="Partnership">Creator Partnership / Submission</SelectItem>
                        <SelectItem value="Licensing">Official Licensing &amp; DMCA</SelectItem>
                        <SelectItem value="Bug">Technical Issue or Bug Report</SelectItem>
                        <SelectItem value="Other">Other Inquiry</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-message" className="text-xs font-semibold text-foreground">
                      Message <span aria-hidden="true">*</span>
                    </Label>
                    <Textarea
                      id="contact-message"
                      name="message"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Include series links, chapter numbers, or account details if relevant."
                      rows={5}
                      required
                      className="rounded-xl text-sm border-[var(--border)] bg-[var(--surface-2)]"
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={sending}
                    className="w-full min-h-[46px] rounded-xl font-semibold text-sm bg-primary text-primary-foreground hover:opacity-95 transition-opacity flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {sending ? (
                      "Sending Message…"
                    ) : (
                      <>
                        <span>Submit Inquiry</span>
                        <Send className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
