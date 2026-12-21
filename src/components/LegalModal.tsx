import { useEffect } from 'react';
import { CheckCircle2, FileText, Lock, ShieldCheck, X } from 'lucide-react';

export type LegalTab = 'privacy' | 'terms';

export const LEGAL_POLICY_VERSION = '2026-12-21';

interface LegalModalProps {
  isOpen: boolean;
  activeTab: LegalTab;
  onTabChange: (tab: LegalTab) => void;
  showAcceptAction?: boolean;
  onAcceptAndClose?: () => void;
  onClose: () => void;
}

export function LegalModal({
  isOpen,
  activeTab,
  onTabChange,
  showAcceptAction = false,
  onAcceptAndClose,
  onClose,
}: LegalModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#e6decb] bg-[#fffdf8] shadow-2xl dark:border-[#2a221b] dark:bg-[#0d0c0b] dark:shadow-[0_24px_72px_-16px_rgba(249,115,22,0.28)]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6decb] bg-[#fbf7ee]/95 px-5 py-4 sm:px-6 dark:border-[#24201c] dark:bg-[#110f0d]/95">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-400">
              {activeTab === 'privacy' ? (
                <Lock className="h-4.5 w-4.5" />
              ) : (
                <FileText className="h-4.5 w-4.5" />
              )}
            </span>
            <div>
              <h2
                id="legal-modal-title"
                className="font-display text-base font-bold text-stone-950 sm:text-lg dark:text-stone-50"
              >
                MyClearCloud Legal &amp; Privacy
              </h2>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Effective December 21, 2026 · Policy Version {LEGAL_POLICY_VERSION}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#e2d7c2] bg-[#f2ece0] p-1 dark:border-[#2a241e] dark:bg-[#161311]">
              <button
                type="button"
                onClick={() => onTabChange('privacy')}
                className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  activeTab === 'privacy'
                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                }`}
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onTabChange('terms')}
                className={`h-8 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  activeTab === 'terms'
                    ? 'bg-[#fffdf8] text-stone-950 shadow-xs dark:bg-orange-500 dark:text-black'
                    : 'text-stone-600 hover:text-stone-950 dark:text-stone-400 dark:hover:text-orange-300'
                }`}
              >
                Terms of Service
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close legal policy page"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-[#f2ece0] hover:text-stone-950 dark:text-stone-400 dark:hover:bg-[#1a1613] dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Legal Document Body */}
        <div className="studio-scroll flex-1 space-y-6 overflow-y-auto px-5 py-6 text-xs leading-relaxed text-stone-700 sm:px-7 dark:text-stone-300">
          {activeTab === 'privacy' ? (
            <>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Plain-English Privacy Summary</span>
                </p>
                <p className="mt-1.5 text-xs text-stone-700 dark:text-stone-300">
                  MyClearCloud <strong>never asks for, collects, or stores</strong> your AWS
                  account password, AWS root credentials, permanent AWS Access Keys, or credit card
                  numbers. Connecting AWS is optional and uses a temporary, least-privilege IAM Role
                  that you can revoke in 1 click inside your AWS Console.
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  1. Information We Collect
                </h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Account Profile:</strong> When you sign in with Google (Firebase
                    Authentication), we store your display name, verified email address, and unique
                    account ID to sync your workspaces privately.
                  </li>
                  <li>
                    <strong>Workspace Architecture Data:</strong> Visual layouts, block settings,
                    budget limits, and auto-sleep preferences you create are stored locally in your
                    browser and, when signed in, synced privately to your Firestore workspace.
                  </li>
                  <li>
                    <strong>Optional AWS IAM Role Metadata:</strong> If you choose to connect an AWS
                    account, we store only your IAM Role ARN, unique External ID, display label, and
                    selected AWS region.
                  </li>
                  <li>
                    <strong>Public GitHub Inspection:</strong> When you paste a public GitHub link
                    into an App Box (Docker), our server fetches only public repository metadata
                    (such as file names and package manifests) to detect the app runtime. We do not
                    clone or retain your private source code.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  2. What We Never Collect or Store
                </h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    We <strong>never</strong> collect AWS root credentials, AWS console passwords,
                    or long-lived IAM Access Keys (<code className="font-mono">AKIA...</code>).
                  </li>
                  <li>
                    We <strong>never</strong> access rows inside your customer PostgreSQL or
                    DynamoDB databases.
                  </li>
                  <li>
                    We <strong>never</strong> store your payment card number or banking details.
                    Paid plan checkouts are handled directly by <strong>Dodo Payments</strong> under
                    PCI-DSS encryption.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  3. How Temporary AWS Access Works
                </h3>
                <p>
                  When you explicitly connect an AWS account, MyClearCloud requests short-lived
                  temporary credentials via AWS Security Token Service (
                  <code className="font-mono">sts:AssumeRole</code>) bound to your unique External
                  ID. Sessions expire automatically (maximum 1 hour), operate strictly within the
                  Read-Only or Scoped Deploy permissions you approved in AWS CloudFormation, and are
                  fully recorded in your own <strong>AWS CloudTrail</strong> audit log.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  4. Third-Party Subprocessors
                </h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Google Firebase (Auth &amp; Firestore):</strong> User authentication and
                    private workspace cloud persistence.
                  </li>
                  <li>
                    <strong>Dodo Payments:</strong> Subscription checkout, receipts, and tax
                    compliance for Pro and Team plans.
                  </li>
                  <li>
                    <strong>Amazon Web Services (AWS):</strong> Contacted only when you explicitly
                    connect your IAM Role or trigger an AWS action.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  5. Your Rights, Export &amp; Instant Revocation
                </h3>
                <p>
                  You can export your architecture at any time as standard Docker, AWS CLI, or
                  Terraform files with zero lock-in. You can revoke MyClearCloud&apos;s access to
                  your AWS account immediately at any time by deleting the{' '}
                  <code className="font-mono">MyClearCloud-ReadOnly-Access</code> or{' '}
                  <code className="font-mono">MyClearCloud-Scoped-Deploy</code> stack in AWS
                  CloudFormation, and you may clear local workspace data or sign out whenever you
                  choose.
                </p>
              </section>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-orange-500/30 bg-orange-500/8 p-4 dark:border-orange-500/25 dark:bg-orange-500/10">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-900 dark:text-orange-300">
                  <FileText className="h-4 w-4" />
                  <span>Plain-English Terms Summary</span>
                </p>
                <p className="mt-1.5 text-xs text-stone-700 dark:text-stone-300">
                  You always own your AWS account, your applications, and every exported Docker,
                  CLI, or Terraform file. MyClearCloud helps you design and manage AWS safely, while
                  all cloud infrastructure charges come directly from AWS under your own AWS
                  account.
                </p>
              </div>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  1. Acceptance &amp; Eligibility
                </h3>
                <p>
                  By creating an account, purchasing a plan, or connecting an AWS IAM Role to
                  MyClearCloud, you agree to these Terms of Service and our Privacy Policy. If you
                  are connecting an AWS account belonging to a company or organization, you represent
                  that you have authority to grant scoped IAM Role access on its behalf.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  2. AWS Cloud Account &amp; Direct AWS Billing
                </h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Optional Connection:</strong> Connecting AWS is completely optional. You
                    may use MyClearCloud in No-Connect Export Mode to generate and run Docker and
                    AWS files on your own infrastructure.
                  </li>
                  <li>
                    <strong>Direct AWS Charges:</strong> Any live AWS resources (such as Amazon S3,
                    ECR, App Runner, Aurora, DynamoDB, or Bedrock) provisioned through your
                    connected role run inside <em>your</em> AWS account and are billed directly to
                    you by Amazon Web Services.
                  </li>
                  <li>
                    <strong>Cost Estimates:</strong> Monthly spend figures displayed in MyClearCloud
                    are good-faith estimates based on typical usage tiers and are not a binding
                    guarantee of your final AWS invoice. You remain responsible for monitoring AWS
                    budgets and usage alerts in your AWS Console.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  3. Security, Scoped Roles &amp; Revocation
                </h3>
                <p>
                  You are responsible for reviewing the CloudFormation YAML permissions before
                  deploying a Read-Only or Scoped Deploy IAM Role in AWS, and for maintaining the
                  security of your Google and AWS accounts. You may revoke MyClearCloud&apos;s
                  cross-account IAM Role immediately at any time inside AWS IAM or CloudFormation.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  4. Subscriptions, Payments &amp; Ownership
                </h3>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Ownership:</strong> You retain 100% ownership of your code, uploaded
                    files, Dockerfiles, scripts, and Terraform templates generated in MyClearCloud.
                  </li>
                  <li>
                    <strong>Paid Plans:</strong> Solo Free includes core visual planning and Docker
                    exports. Pro and Team plans are billed through Dodo Payments and require a
                    signed-in account before purchase.
                  </li>
                  <li>
                    <strong>Acceptable Use:</strong> You agree not to use MyClearCloud to deploy
                    malware, unlawful content, unauthorized network scanning, or abusive workloads
                    that violate AWS&apos;s Acceptable Use Policy.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h3 className="font-display text-sm font-bold text-stone-950 dark:text-stone-100">
                  5. Disclaimer &amp; Limitation of Liability
                </h3>
                <p>
                  MyClearCloud is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;
                  without warranties of any kind, express or implied. To the maximum extent
                  permitted by applicable law, MyClearCloud is not liable for indirect, incidental,
                  or consequential damages, cloud provider outages (AWS, Firebase, or third-party
                  services), unexpected cloud usage charges, or data loss resulting from user
                  actions or configuration changes.
                </p>
              </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6decb] bg-[#fbf7ee]/90 px-5 py-3.5 sm:px-6 dark:border-[#24201c] dark:bg-[#100e0c]/90">
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Questions? Review your active IAM Role anytime in AWS CloudFormation &amp; CloudTrail.
          </p>
          <div className="flex items-center gap-2">
            {showAcceptAction && onAcceptAndClose ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-9 items-center rounded-lg border border-[#dfd5c1] px-3.5 text-xs font-medium text-stone-700 hover:bg-[#f2ece0] dark:border-[#2e261f] dark:text-stone-300 dark:hover:bg-[#1a1613]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={onAcceptAndClose}
                  className="glow-orange-cta inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>I Have Read &amp; Accept</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="glow-orange-cta inline-flex h-9 items-center rounded-lg bg-orange-600 px-4 text-xs font-semibold text-white hover:bg-orange-500 dark:bg-orange-500 dark:text-black dark:hover:bg-orange-400"
              >
                Done
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
