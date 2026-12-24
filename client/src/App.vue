<template>
	<div id="app">
		<router-view />
		<SignIn />
		<Toast />
	</div>
</template>

<script setup lang="ts">
import Toast from './components/Toast.vue';
import SignIn from './pages/SignIn.vue';
</script>
