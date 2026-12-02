<template>
	<footer class="footer">
		<section class="section small major inline bg active">
			<div class="fixed fixed-max-xs grid grid-xs-1">
				<div class="footer-section">
					<div class="text-bold f4">{{ model.contact.title }}</div>
					<p>Email: {{ model.contact.email }}</p>
					<p>Phone: {{ model.contact.phone }}</p>
					<p>Address: {{ model.contact.address }}</p>
				</div>
				<div class="footer-section">
					<div class="text-bold f4">{{ model.social.title }}</div>
					<div class="footer-social-link">
						<a
							v-for="(link, index) in model.social.links"
							:key="index"
							:href="link.href"
							:aria-label="link.ariaLabel"
						>
							<i :class="`icon-${link.icon}`"></i>
						</a>
					</div>
				</div>
				<nav>
					<ul class="flex">
						<li v-for="(item, index) in model.menu" :key="index">
							<a :href="item.href">{{ item.text }}</a>
						</li>
					</ul>
				</nav>
				<div class="footer-section default bg">
					<div class="text-bold f4">Newsletter</div>
					<p>Stay updated with our latest news and updates.</p>
					<form class="input minor left">
						<input type="email" placeholder="Enter your email" required />
						<button type="submit" class="btn primary" aria-label="Subscribe">
							<i class="icon-envelope"></i>
						</button>
					</form>
				</div>
				<div class="footer-bottom">
					<p>&copy; {{ model.year }} {{ model.appName }}. All rights reserved.</p>
				</div>
			</div>
		</section>
		<section class="section small inline bg">
			<div class="f6">
				This website is for informational purposes only and does not constitute legal, financial, or
				investment advice. The information provided is not intended to be a substitute for
				professional advice. Always consult with a qualified professional before making any
				financial decisions. &copy;
				{{ model.year }}
				{{ model.appName }}. All rights reserved.
			</div>
		</section>
	</footer>
</template>

<script setup lang="ts">
import type { FooterModel } from '../store';

/** Site footer for app pages (Home, sitemap, property). */
defineProps<{
	model: FooterModel;
}>();
</script>
