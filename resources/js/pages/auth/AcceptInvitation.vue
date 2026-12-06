<script setup lang="ts">
import { Form, Head } from '@inertiajs/vue3';
import { Lock, Mail } from '@lucide/vue';
import { useI18n } from 'vue-i18n';
import InputError from '@/components/InputError.vue';
import PasswordInput from '@/components/PasswordInput.vue';
import TextLink from '@/components/TextLink.vue';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { login } from '@/routes';
import { accept } from '@/routes/invitation';

defineProps<{
    token: string;
    email: string | null;
    state: 'valid' | 'invalid';
}>();

const { t } = useI18n();
</script>

<template>
    <Head
        :title="
            state === 'valid'
                ? t('auth.invitation.title')
                : t('auth.invitation.invalid_title')
        "
    />

    <template v-if="state === 'valid'">
        <div class="mb-8 space-y-2 text-center lg:text-start">
            <h1
                class="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
            >
                {{ t('auth.invitation.title') }}
            </h1>
            <p class="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {{ t('auth.invitation.description') }}
            </p>
        </div>

        <Form
            v-bind="accept.form(token)"
            :reset-on-success="['password', 'password_confirmation']"
            v-slot="{ errors, processing }"
            class="flex flex-col gap-5"
        >
            <div class="space-y-4.5">
                <div v-if="email" class="space-y-1.5 text-start">
                    <Label
                        class="flex items-center gap-1.5 text-xs font-semibold text-foreground"
                    >
                        <Mail
                            class="size-3.5 text-onda-blue-600 dark:text-onda-blue-400"
                        />
                        <span>{{ t('auth.invitation.email') }}</span>
                    </Label>
                    <p class="text-sm" data-testid="invitation-email">
                        <bdi dir="ltr">{{ email }}</bdi>
                    </p>
                </div>

                <div class="space-y-1.5 text-start">
                    <Label
                        for="password"
                        class="flex items-center gap-1.5 text-xs font-semibold text-foreground"
                    >
                        <Lock
                            class="size-3.5 text-onda-blue-600 dark:text-onda-blue-400"
                        />
                        <span>{{ t('auth.invitation.password') }}</span>
                        <span class="text-destructive">*</span>
                    </Label>
                    <PasswordInput
                        id="password"
                        name="password"
                        autocomplete="new-password"
                        autofocus
                        :tabindex="1"
                        :aria-invalid="errors.password ? 'true' : undefined"
                    />
                    <InputError :message="errors.password" />
                </div>

                <div class="space-y-1.5 text-start">
                    <Label
                        for="password_confirmation"
                        class="flex items-center gap-1.5 text-xs font-semibold text-foreground"
                    >
                        <Lock
                            class="size-3.5 text-onda-blue-600 dark:text-onda-blue-400"
                        />
                        <span>{{
                            t('auth.invitation.password_confirmation')
                        }}</span>
                        <span class="text-destructive">*</span>
                    </Label>
                    <PasswordInput
                        id="password_confirmation"
                        name="password_confirmation"
                        autocomplete="new-password"
                        :tabindex="2"
                    />
                    <InputError :message="errors.password_confirmation" />
                </div>

                <div class="pt-2">
                    <Button
                        type="submit"
                        class="h-10 w-full cursor-pointer rounded-lg text-sm font-semibold shadow-xs"
                        :tabindex="3"
                        :disabled="processing"
                        data-testid="invitation-submit"
                    >
                        <Spinner
                            v-if="processing"
                            class="me-2 size-4 text-white"
                        />
                        <span>{{
                            processing
                                ? t('auth.invitation.submitting')
                                : t('auth.invitation.submit')
                        }}</span>
                    </Button>
                </div>
            </div>
        </Form>
    </template>

    <div v-else role="alert" class="space-y-4 text-center lg:text-start">
        <h1
            class="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
        >
            {{ t('auth.invitation.invalid_title') }}
        </h1>
        <p class="text-sm leading-relaxed text-muted-foreground">
            {{ t('auth.invitation.invalid_body') }}
        </p>
        <TextLink
            :href="login()"
            class="font-semibold text-onda-blue-600 hover:underline dark:text-onda-blue-400"
        >
            {{ t('auth.invitation.back_to_login') }}
        </TextLink>
    </div>
</template>
