<?php

declare(strict_types=1);

namespace App\Notifications\Auth;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * Tells the PREVIOUS address that the account no longer uses it: the one
 * mailbox a hijacker does not control. Sent on demand (the account already
 * has the new address) and never names the new address.
 */
class EmailChangedNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(private readonly string $name, string $locale)
    {
        $this->locale = $locale;
        $this->onQueue('default');
        $this->afterCommit();
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject(__('email_changed.subject'))
            ->view('mail.corporate', [
                'subject' => __('email_changed.subject'),
                'locale' => $this->locale,
                'title' => __('email_changed.title'),
                'greeting' => __('email_changed.greeting', ['name' => $this->name]),
                'introLines' => [__('email_changed.intro')],
                'showFeatures' => false,
                'warningTitle' => __('email_changed.warning_title'),
                'warningText' => __('email_changed.warning_text'),
                'outroLines' => [
                    __('email_changed.outro_support'),
                    __('email_changed.outro_regards'),
                    __('email_changed.outro_signature'),
                ],
            ]);
    }
}
