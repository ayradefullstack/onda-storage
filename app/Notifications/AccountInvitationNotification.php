<?php

declare(strict_types=1);

namespace App\Notifications;

use App\Models\User;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * "Set your password" mail for a newly created staff account.
 *
 * - Queued and after-commit: the worker never sees the invitation row before
 *   it is committed, and a rolled-back creation sends nothing.
 * - ShouldBeEncrypted: the payload carries the plaintext token (it must, to be
 *   mailed), so the queued job is encrypted at rest.
 * - Does NOT name the creator: an invited account learns who invited it from
 *   the people around it, not from a mail anyone could forward.
 * - Skipped if the account has meanwhile been verified (redeemed or reset).
 */
class AccountInvitationNotification extends Notification implements ShouldBeEncrypted, ShouldQueue
{
    use QueuedForAuthor;

    public int $tries = 3;

    public function __construct(private readonly string $token, ?string $locale = null)
    {
        // A queued notification runs without the request locale; carry it.
        $this->locale = $locale ?? app()->getLocale();
        $this->afterCommit();
    }

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    /**
     * @return array<string, string>
     */
    public function viaQueues(): array
    {
        return ['mail' => 'default'];
    }

    /**
     * @return array<int, int>
     */
    public function backoff(): array
    {
        return [60, 300];
    }

    public function shouldSend(object $notifiable, string $channel): bool
    {
        return $notifiable instanceof User && $notifiable->email_verified_at === null;
    }

    public function toMail(object $notifiable): MailMessage
    {
        $minutes = (int) config('auth.invitation_expire', 4320);

        return (new MailMessage)
            ->subject(__('invitation.mail.subject'))
            ->view('mail.corporate', [
                'subject' => __('invitation.mail.subject'),
                'locale' => $this->locale,
                'title' => __('invitation.mail.title'),
                'greeting' => __('invitation.mail.greeting', ['name' => $notifiable instanceof User ? $notifiable->name : '']),
                'introLines' => [
                    __('invitation.mail.intro'),
                    __('invitation.mail.expires', ['minutes' => $minutes]),
                ],
                'showFeatures' => false,
                'actionText' => __('invitation.mail.action'),
                'actionUrl' => route('invitation.show', ['token' => $this->token]),
                'subcopy' => __('invitation.mail.subcopy', ['action' => __('invitation.mail.action')]),
                'warningTitle' => __('invitation.mail.warning_title'),
                'warningText' => __('invitation.mail.warning_text'),
                'outroLines' => [
                    __('invitation.mail.outro_support'),
                    __('invitation.mail.outro_regards'),
                    __('invitation.mail.outro_signature'),
                ],
            ]);
    }
}
